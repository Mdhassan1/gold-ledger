import { CustomerImageRow, getStore, persistStore } from '../database/webStore';
import { AppError } from '../utils/errors';
import { createId } from '../utils/ids';
import { nowIso } from '../utils/dateUtils';
import { validateImageInput } from '../utils/validation';
import { assertActiveCustomer, getCustomer } from './customerService';
import { webFileStore } from './fileStore';

export interface CustomerImageView extends CustomerImageRow {
  display_uri: string | null;
}

function attachDisplay(row: CustomerImageRow): CustomerImageView {
  return {
    ...row,
    display_uri: webFileStore.getDisplayUrl(row.local_uri),
  };
}

export async function listCustomerImages(customerId: string): Promise<CustomerImageView[]> {
  await getCustomer(customerId);
  const db = getStore();
  return db.customer_images
    .filter((img) => img.customer_id === customerId)
    .sort((a, b) => {
      if (a.image_date !== b.image_date) return b.image_date.localeCompare(a.image_date);
      return b.created_at.localeCompare(a.created_at);
    })
    .map(attachDisplay);
}

export async function addCustomerImage(input: {
  customerId: string;
  imageName: string;
  imageDate: string;
  sourceUri: string;
  mimeType?: string | null;
  fileName?: string | null;
}): Promise<CustomerImageView> {
  const data = validateImageInput(input);
  await assertActiveCustomer(input.customerId);
  const imageId = createId();
  const stored = await webFileStore.saveFromDataUrl({
    customerId: input.customerId,
    imageId,
    dataUrl: input.sourceUri,
    mimeType: input.mimeType,
    fileName: input.fileName,
  });

  const db = getStore();
  const record: CustomerImageRow = {
    id: imageId,
    customer_id: input.customerId,
    image_name: data.imageName,
    image_date: data.imageDate,
    local_uri: stored.uri,
    mime_type: stored.mimeType || null,
    created_at: nowIso(),
  };

  try {
    db.customer_images.push(record);
    persistStore(db);
  } catch (error) {
    await webFileStore.delete(stored.uri);
    throw error;
  }
  return attachDisplay(record);
}

export async function deleteCustomerImage(customerId: string, imageId: string): Promise<void> {
  const db = getStore();
  const row = db.customer_images.find((img) => img.id === imageId && img.customer_id === customerId);
  if (!row) throw new AppError('NOT_FOUND', 'Image not found for this customer.');
  await webFileStore.delete(row.local_uri);
  db.customer_images = db.customer_images.filter((img) => !(img.id === imageId && img.customer_id === customerId));
  persistStore(db);
}

export async function getCustomerImage(customerId: string, imageId: string): Promise<CustomerImageView> {
  const db = getStore();
  const row = db.customer_images.find((img) => img.id === imageId && img.customer_id === customerId);
  if (!row) throw new AppError('NOT_FOUND', 'Image not found for this customer.');
  return attachDisplay(row);
}

export async function getStorageInfo(): Promise<{ imageCount: number; bytes: number; missing: number }> {
  const db = getStore();
  let bytes = 0;
  let missing = 0;
  for (const image of db.customer_images) {
    const size = await webFileStore.size(image.local_uri);
    if (!size) missing += 1;
    bytes += size;
  }
  return { imageCount: db.customer_images.length, bytes, missing };
}
