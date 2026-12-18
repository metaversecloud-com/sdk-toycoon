import type { Config } from "jest";

const config: Config = {
  preset: "ts-jest",
  testEnvironment: "node",
  roots: ["<rootDir>/"],
  testMatch: ["**/tests/**/*.test.ts"],
  setupFilesAfterEnv: ["<rootDir>/jest.setup.ts"],
  clearMocks: true,
  restoreMocks: true,

  moduleNameMapper: {
    // Every import of the Topia SDK uses the mock
    "^@rtsdk/topia$": "<rootDir>/mocks/@rtsdk/topia.ts",
    "^@rtsdk/topia/(.*)$": "<rootDir>/mocks/@rtsdk/topia.ts",

    // @shared/* is the shared folder (the .js extension is dropped for ts-jest)
    "^@shared/(.*)\\.js$": "<rootDir>/../shared/$1",
    "^@shared/(.*)$": "<rootDir>/../shared/$1",

    // @utils/* is server/utils
    "^@utils/(.*)\\.js$": "<rootDir>/utils/$1",
    "^@utils/(.*)$": "<rootDir>/utils/$1",

    // Relative imports are written with .js for Node's ES modules; ts-jest needs them without it
    "^(\\.{1,2}/.*)\\.js$": "$1",
  },
};

export default config;
