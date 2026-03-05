module.exports = {
  preset: 'ts-jest',
  testEnvironment: 'node',
  testMatch: ['**/test/**/*.test.ts'],
  verbose: true,
  collectCoverage: true,
  transform: {
    '^.+\\.ts$': 'ts-jest'
  },
  setupFiles: ['./test/setup.ts']
};