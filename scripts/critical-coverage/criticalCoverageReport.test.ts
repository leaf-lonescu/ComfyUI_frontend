import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

import { describe, expect, it, onTestFinished } from 'vitest'

import {
  compareCriticalCoverageReports,
  createCriticalCoverageReport,
  readCriticalCoverageReport
} from './criticalCoverageReport'
import type {
  CriticalBranchCoverage,
  CriticalCoverageReport
} from './criticalCoverageReport'

const GENERATED_AT = '2026-07-10T00:00:00.000Z'

describe('createCriticalCoverageReport', () => {
  it('extracts critical branches and calculates coverage totals', () => {
    const fixture = createLcovFixture(`
SF:src/stores/queueStore.ts
BRDA:10,0,0,3
BRDA:10,0,1,0
BRDA:11,0,0,-
end_of_record
SF:src/components/QueuePanel.vue
BRDA:20,0,0,4
end_of_record
`)

    const report = createCriticalCoverageReport({
      inputPath: fixture.inputPath,
      sha: 'head-sha',
      generatedAt: GENERATED_AT,
      cwd: fixture.directory
    })

    expect(report.totals).toEqual({
      files: 1,
      branches: 3,
      coveredBranches: 1
    })
    expect(
      report.branches.map(({ key, taken, covered }) => ({
        key,
        taken,
        covered
      }))
    ).toEqual([
      {
        key: 'src/stores/queueStore.ts:10:0:0',
        taken: 3,
        covered: true
      },
      {
        key: 'src/stores/queueStore.ts:10:0:1',
        taken: 0,
        covered: false
      },
      {
        key: 'src/stores/queueStore.ts:11:0:0',
        taken: null,
        covered: false
      }
    ])
  })
})

describe('readCriticalCoverageReport', () => {
  it('rejects malformed artifacts', () => {
    const directory = createTempDirectory()
    const inputPath = join(directory, 'coverage.json')
    writeFileSync(
      inputPath,
      JSON.stringify({
        ...createReport('sha', []),
        branches: [{ key: 'invalid' }]
      })
    )

    expect(() => readCriticalCoverageReport(inputPath)).toThrow(
      `Invalid critical coverage report: ${inputPath}`
    )
  })
})

describe('compareCriticalCoverageReports', () => {
  it('compares only shared branches and reports branch-universe drift', () => {
    const shared = createBranch('src/stores/shared.ts', true)
    const base = createReport('base-sha', [
      shared,
      createBranch('src/stores/base-only.ts', true)
    ])
    const head = createReport('head-sha', [
      shared,
      createBranch('src/stores/head-only.ts', false)
    ])

    expect(compareCriticalCoverageReports(base, head)).toMatchObject({
      commonBranches: 1,
      baseOnlyBranches: 1,
      headOnlyBranches: 1,
      commonCoveredBranchesInBase: 1,
      commonCoveredBranchesInHead: 1,
      coveredBranchDelta: 0
    })
  })
})

function createLcovFixture(lcov: string): {
  directory: string
  inputPath: string
} {
  const directory = createTempDirectory()
  const inputPath = join(directory, 'lcov.info')
  writeFileSync(inputPath, lcov.trimStart())
  return { directory, inputPath }
}

function createTempDirectory(): string {
  const directory = mkdtempSync(join(tmpdir(), 'critical-coverage-'))
  onTestFinished(() => rmSync(directory, { recursive: true, force: true }))
  return directory
}

function createReport(
  sha: string,
  branches: CriticalBranchCoverage[]
): CriticalCoverageReport {
  return {
    schemaVersion: 1,
    source: 'lcov',
    sha,
    generatedAt: GENERATED_AT,
    inputPath: 'lcov.info',
    criticalDirs: ['src/stores'],
    totals: {
      files: new Set(branches.map(({ file }) => file)).size,
      branches: branches.length,
      coveredBranches: branches.filter(({ covered }) => covered).length
    },
    branches
  }
}

function createBranch(file: string, covered: boolean): CriticalBranchCoverage {
  return {
    key: `${file}:1:0:0`,
    file,
    line: 1,
    block: '0',
    branch: '0',
    taken: covered ? 1 : 0,
    covered
  }
}
