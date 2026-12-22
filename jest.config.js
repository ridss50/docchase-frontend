/** next/jest is avoided on purpose: these are plain component tests and need no Next.js build step. */
module.exports = {
  testEnvironment: 'jsdom', maxWorkers: 2, testMatch: ['<rootDir>/tests/unit/**/*.test.tsx'], setupFilesAfterEnv: ['<rootDir>/tests/setup.ts'],
  transform: { '^.+\\.(t|j|mj)sx?$': ['@swc/jest', { jsc: { parser: { syntax: 'typescript', tsx: true }, transform: { react: { runtime: 'automatic' } }, target: 'es2022' }, module: { type: 'commonjs' } }] },
  moduleNameMapper: { '^@/(.*)$': '<rootDir>/src/$1', '\\.css$': '<rootDir>/tests/style.js' },
  transformIgnorePatterns: ['/node_modules/(?!.*(react-day-picker|date-fns|@date-fns|cmdk|sonner|lucide-react))'],
};
