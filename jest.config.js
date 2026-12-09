module.exports = {
  testEnvironment: 'node',
  setupFiles: ['./tests/jest.setup.js'],
  testMatch: ['**/tests/**/*.test.js'],
  transformIgnorePatterns: ['node_modules/(?!(@noble)/)'],
};
