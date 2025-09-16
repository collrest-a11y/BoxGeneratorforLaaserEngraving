#!/usr/bin/env node

/**
 * Coverage reporting script for both frontend and backend
 * Generates unified coverage reports and sends to coverage services
 */

const fs = require('fs');
const path = require('path');
const { execSync } = require('child_process');

const ROOT_DIR = path.join(__dirname, '..');
const FRONTEND_DIR = path.join(ROOT_DIR, 'frontend');
const BACKEND_DIR = path.join(ROOT_DIR, 'backend');
const COVERAGE_DIR = path.join(ROOT_DIR, 'coverage');

function log(message) {
  console.log(`[Coverage] ${message}`);
}

function runCommand(command, cwd = ROOT_DIR) {
  try {
    const result = execSync(command, {
      cwd,
      stdio: 'inherit',
      encoding: 'utf8'
    });
    return result;
  } catch (error) {
    console.error(`Error running command: ${command}`);
    console.error(error.message);
    process.exit(1);
  }
}

function ensureDirectory(dir) {
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
}

function generateFrontendCoverage() {
  log('Generating frontend coverage...');

  if (fs.existsSync(FRONTEND_DIR)) {
    runCommand('npm run test:coverage', FRONTEND_DIR);

    // Copy frontend coverage to unified location
    const frontendCoverage = path.join(FRONTEND_DIR, 'coverage');
    const unifiedFrontend = path.join(COVERAGE_DIR, 'frontend');

    if (fs.existsSync(frontendCoverage)) {
      ensureDirectory(unifiedFrontend);
      runCommand(`cp -r ${frontendCoverage}/* ${unifiedFrontend}/`);
    }
  } else {
    log('Frontend directory not found, skipping frontend coverage');
  }
}

function generateBackendCoverage() {
  log('Generating backend coverage...');

  if (fs.existsSync(BACKEND_DIR)) {
    runCommand('pytest --cov=app --cov-report=html --cov-report=xml --cov-report=json', BACKEND_DIR);

    // Copy backend coverage to unified location
    const backendCoverage = path.join(BACKEND_DIR, 'htmlcov');
    const unifiedBackend = path.join(COVERAGE_DIR, 'backend');

    if (fs.existsSync(backendCoverage)) {
      ensureDirectory(unifiedBackend);
      runCommand(`cp -r ${backendCoverage}/* ${unifiedBackend}/`);
    }

    // Copy XML and JSON reports
    const xmlReport = path.join(BACKEND_DIR, 'coverage.xml');
    const jsonReport = path.join(BACKEND_DIR, 'coverage.json');

    if (fs.existsSync(xmlReport)) {
      runCommand(`cp ${xmlReport} ${COVERAGE_DIR}/backend-coverage.xml`);
    }

    if (fs.existsSync(jsonReport)) {
      runCommand(`cp ${jsonReport} ${COVERAGE_DIR}/backend-coverage.json`);
    }
  } else {
    log('Backend directory not found, skipping backend coverage');
  }
}

function generateUnifiedReport() {
  log('Generating unified coverage report...');

  const frontendSummary = path.join(COVERAGE_DIR, 'frontend', 'coverage-summary.json');
  const backendSummary = path.join(COVERAGE_DIR, 'backend-coverage.json');

  let report = {
    timestamp: new Date().toISOString(),
    frontend: null,
    backend: null,
    combined: {
      lines: { total: 0, covered: 0, percentage: 0 },
      statements: { total: 0, covered: 0, percentage: 0 },
      functions: { total: 0, covered: 0, percentage: 0 },
      branches: { total: 0, covered: 0, percentage: 0 }
    }
  };

  // Load frontend coverage
  if (fs.existsSync(frontendSummary)) {
    const frontendData = JSON.parse(fs.readFileSync(frontendSummary, 'utf8'));
    report.frontend = frontendData.total;
  }

  // Load backend coverage
  if (fs.existsSync(backendSummary)) {
    const backendData = JSON.parse(fs.readFileSync(backendSummary, 'utf8'));
    report.backend = {
      lines: {
        total: backendData.totals.num_statements,
        covered: backendData.totals.covered_lines,
        percentage: backendData.totals.percent_covered
      }
    };
  }

  // Calculate combined coverage
  if (report.frontend && report.backend) {
    const frontendLines = report.frontend.lines;
    const backendLines = report.backend.lines;

    report.combined.lines.total = frontendLines.total + backendLines.total;
    report.combined.lines.covered = frontendLines.covered + backendLines.covered;
    report.combined.lines.percentage =
      (report.combined.lines.covered / report.combined.lines.total) * 100;
  }

  // Write unified report
  const reportPath = path.join(COVERAGE_DIR, 'unified-coverage.json');
  fs.writeFileSync(reportPath, JSON.stringify(report, null, 2));

  log(`Unified coverage report written to: ${reportPath}`);

  // Log summary
  console.log('\n=== Coverage Summary ===');
  if (report.frontend) {
    console.log(`Frontend: ${report.frontend.lines.pct}% lines covered`);
  }
  if (report.backend) {
    console.log(`Backend: ${report.backend.lines.percentage.toFixed(2)}% lines covered`);
  }
  if (report.combined.lines.total > 0) {
    console.log(`Combined: ${report.combined.lines.percentage.toFixed(2)}% lines covered`);
  }
}

function uploadToCodecov() {
  log('Uploading coverage to Codecov...');

  // Check if Codecov token is available
  if (!process.env.CODECOV_TOKEN) {
    log('CODECOV_TOKEN not set, skipping upload');
    return;
  }

  try {
    // Upload frontend coverage
    const frontendLcov = path.join(FRONTEND_DIR, 'coverage', 'lcov.info');
    if (fs.existsSync(frontendLcov)) {
      runCommand(`npx codecov -f ${frontendLcov} -F frontend`);
    }

    // Upload backend coverage
    const backendXml = path.join(BACKEND_DIR, 'coverage.xml');
    if (fs.existsSync(backendXml)) {
      runCommand(`npx codecov -f ${backendXml} -F backend`);
    }
  } catch (error) {
    log('Failed to upload to Codecov, continuing...');
  }
}

// Main execution
function main() {
  log('Starting coverage report generation...');

  // Ensure coverage directory exists
  ensureDirectory(COVERAGE_DIR);

  // Generate coverage for both frontend and backend
  generateFrontendCoverage();
  generateBackendCoverage();

  // Generate unified report
  generateUnifiedReport();

  // Upload to coverage services (if configured)
  if (process.env.CI) {
    uploadToCodecov();
  }

  log('Coverage report generation complete!');
}

// Run if called directly
if (require.main === module) {
  main();
}

module.exports = {
  generateFrontendCoverage,
  generateBackendCoverage,
  generateUnifiedReport
};