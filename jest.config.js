export default {
	transform: {},
	testEnvironment: 'node',
	testMatch: ['<rootDir>/test/**/*.test.js'],
	testTimeout: 10000,
	collectCoverage: false,
	collectCoverageFrom: ['src/**/*.js'],
	coverageDirectory: 'coverage',
	coverageThreshold: {
		global: { statements: 90, branches: 85, functions: 95, lines: 90 }
	}
};
