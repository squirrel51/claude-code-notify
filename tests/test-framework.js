/**
 * 测试框架 - 用于所有模块的单元测试和集成测试
 * 提供断言、模拟、日志等测试工具
 */

import { createInterface } from 'readline';
import { promises as fs } from 'fs';
import path from 'path';

// 测试结果统计
export class TestResults {
  constructor() {
    this.total = 0;
    this.passed = 0;
    this.failed = 0;
    this.skipped = 0;
    this.results = [];
    this.startTime = Date.now();
  }

  addResult(testName, status, error = null, duration = 0) {
    this.total++;
    if (status === 'passed') this.passed++;
    if (status === 'failed') this.failed++;
    if (status === 'skipped') this.skipped++;

    this.results.push({
      name: testName,
      status,
      error: error ? error.message : null,
      stack: error ? error.stack : null,
      duration
    });
  }

  getSummary() {
    const totalDuration = Date.now() - this.startTime;
    return {
      total: this.total,
      passed: this.passed,
      failed: this.failed,
      skipped: this.skipped,
      passRate: this.total > 0 ? ((this.passed / this.total) * 100).toFixed(2) : 0,
      duration: totalDuration,
      results: this.results
    };
  }

  printSummary() {
    const summary = this.getSummary();
    console.log('\n' + '='.repeat(80));
    console.log('测试摘要');
    console.log('='.repeat(80));
    console.log(`总测试数: ${summary.total}`);
    console.log(`✓ 通过: ${summary.passed} (${summary.passRate}%)`);
    console.log(`✗ 失败: ${summary.failed}`);
    console.log(`⊘ 跳过: ${summary.skipped}`);
    console.log(`总耗时: ${summary.duration}ms`);
    console.log('='.repeat(80) + '\n');

    if (summary.failed > 0) {
      console.log('失败的测试:\n');
      summary.results
        .filter(r => r.status === 'failed')
        .forEach(r => {
          console.log(`  ✗ ${r.name}`);
          console.log(`    错误: ${r.error}`);
          if (r.stack) {
            console.log(`    堆栈:\n${r.stack.split('\n').map(l => '      ' + l).join('\n')}`);
          }
        });
      console.log('');
    }
  }
}

// 测试套件
export class TestSuite {
  constructor(name) {
    this.name = name;
    this.tests = [];
    this.beforeEachHooks = [];
    this.afterEachHooks = [];
    this.beforeAllHooks = [];
    this.afterAllHooks = [];
  }

  beforeAll(fn) {
    this.beforeAllHooks.push(fn);
  }

  afterAll(fn) {
    this.afterAllHooks.push(fn);
  }

  beforeEach(fn) {
    this.beforeEachHooks.push(fn);
  }

  afterEach(fn) {
    this.afterEachHooks.push(fn);
  }

  test(name, fn, options = {}) {
    this.tests.push({ name, fn, options });
  }

  skip(name, fn) {
    this.tests.push({ name, fn, options: { skip: true } });
  }

  async run(results = new TestResults()) {
    console.log(`\n📦 测试套件: ${this.name}`);
    console.log('─'.repeat(80));

    // 运行 beforeAll 钩子
    for (const hook of this.beforeAllHooks) {
      await hook();
    }

    // 运行所有测试
    for (const test of this.tests) {
      if (test.options.skip) {
        console.log(`  ⊘ ${test.name} (跳过)`);
        results.addResult(`${this.name} > ${test.name}`, 'skipped');
        continue;
      }

      const testStart = Date.now();

      try {
        // 运行 beforeEach 钩子
        for (const hook of this.beforeEachHooks) {
          await hook();
        }

        // 运行测试
        await test.fn();

        // 运行 afterEach 钩子
        for (const hook of this.afterEachHooks) {
          await hook();
        }

        const duration = Date.now() - testStart;
        console.log(`  ✓ ${test.name} (${duration}ms)`);
        results.addResult(`${this.name} > ${test.name}`, 'passed', null, duration);
      } catch (error) {
        const duration = Date.now() - testStart;
        console.log(`  ✗ ${test.name} (${duration}ms)`);
        console.log(`    错误: ${error.message}`);
        results.addResult(`${this.name} > ${test.name}`, 'failed', error, duration);
      }
    }

    // 运行 afterAll 钩子
    for (const hook of this.afterAllHooks) {
      await hook();
    }

    return results;
  }
}

// 断言工具
export class Assert {
  static equal(actual, expected, message = '') {
    if (actual !== expected) {
      throw new Error(
        message || `断言失败: 期望 ${JSON.stringify(expected)}，实际 ${JSON.stringify(actual)}`
      );
    }
  }

  static notEqual(actual, expected, message = '') {
    if (actual === expected) {
      throw new Error(
        message || `断言失败: 期望值不等于 ${JSON.stringify(expected)}`
      );
    }
  }

  static deepEqual(actual, expected, message = '') {
    const actualStr = JSON.stringify(actual, null, 2);
    const expectedStr = JSON.stringify(expected, null, 2);
    if (actualStr !== expectedStr) {
      throw new Error(
        message || `断言失败:\n期望:\n${expectedStr}\n实际:\n${actualStr}`
      );
    }
  }

  static truthy(value, message = '') {
    if (!value) {
      throw new Error(message || `断言失败: 期望真值，实际为 ${value}`);
    }
  }

  static falsy(value, message = '') {
    if (value) {
      throw new Error(message || `断言失败: 期望假值，实际为 ${value}`);
    }
  }

  static throws(fn, errorType, message = '') {
    let threw = false;
    let error = null;

    try {
      fn();
    } catch (e) {
      threw = true;
      error = e;
    }

    if (!threw) {
      throw new Error(message || '断言失败: 期望函数抛出异常');
    }

    if (errorType && !(error instanceof errorType)) {
      throw new Error(
        message || `断言失败: 期望抛出 ${errorType.name}，实际抛出 ${error.constructor.name}`
      );
    }
  }

  static async throwsAsync(fn, errorType, message = '') {
    let threw = false;
    let error = null;

    try {
      await fn();
    } catch (e) {
      threw = true;
      error = e;
    }

    if (!threw) {
      throw new Error(message || '断言失败: 期望异步函数抛出异常');
    }

    if (errorType && !(error instanceof errorType)) {
      throw new Error(
        message || `断言失败: 期望抛出 ${errorType.name}，实际抛出 ${error.constructor.name}`
      );
    }
  }

  static contains(array, value, message = '') {
    if (!array.includes(value)) {
      throw new Error(
        message || `断言失败: 数组不包含值 ${JSON.stringify(value)}`
      );
    }
  }

  static notContains(array, value, message = '') {
    if (array.includes(value)) {
      throw new Error(
        message || `断言失败: 数组不应包含值 ${JSON.stringify(value)}`
      );
    }
  }

  static match(string, pattern, message = '') {
    if (!pattern.test(string)) {
      throw new Error(
        message || `断言失败: 字符串 "${string}" 不匹配模式 ${pattern}`
      );
    }
  }

  static fileExists(filePath, message = '') {
    try {
      require('fs').statSync(filePath);
    } catch (e) {
      throw new Error(message || `断言失败: 文件不存在 ${filePath}`);
    }
  }
}

// 模拟工具
export class Mock {
  static fn(implementation) {
    const calls = [];
    const mockFn = function(...args) {
      calls.push(args);
      if (implementation) {
        return implementation(...args);
      }
    };
    mockFn.calls = calls;
    mockFn.callCount = () => calls.length;
    mockFn.calledWith = (...args) => {
      return calls.some(call =>
        call.length === args.length &&
        call.every((arg, i) => arg === args[i])
      );
    };
    return mockFn;
  }

  static async delay(ms) {
    return new Promise(resolve => setTimeout(resolve, ms));
  }
}

// 测试辅助工具
export class TestHelpers {
  static async createTempFile(filename, content) {
    const tempDir = path.join(process.cwd(), 'tests', 'temp');
    await fs.mkdir(tempDir, { recursive: true });
    const filePath = path.join(tempDir, filename);
    await fs.writeFile(filePath, content, 'utf-8');
    return filePath;
  }

  static async cleanTempFiles() {
    const tempDir = path.join(process.cwd(), 'tests', 'temp');
    try {
      const files = await fs.readdir(tempDir);
      for (const file of files) {
        await fs.unlink(path.join(tempDir, file));
      }
      await fs.rmdir(tempDir);
    } catch (e) {
      // 目录不存在，忽略
    }
  }

  static async readJsonFile(filePath) {
    const content = await fs.readFile(filePath, 'utf-8');
    return JSON.parse(content);
  }

  static captureConsole() {
    const logs = [];
    const errors = [];

    const originalLog = console.log;
    const originalError = console.error;

    console.log = (...args) => {
      logs.push(args.join(' '));
      originalLog(...args);
    };

    console.error = (...args) => {
      errors.push(args.join(' '));
      originalError(...args);
    };

    return {
      logs,
      errors,
      restore() {
        console.log = originalLog;
        console.error = originalError;
      }
    };
  }
}

// 导出全局测试函数
export const describe = (name, fn) => {
  const suite = new TestSuite(name);
  fn(suite);
  return suite;
};

export const it = (name, fn) => ({ name, fn });

// 测试运行器
export class TestRunner {
  constructor() {
    this.suites = [];
  }

  addSuite(suite) {
    this.suites.push(suite);
  }

  async runAll() {
    console.log('\n' + '='.repeat(80));
    console.log('开始测试执行');
    console.log('='.repeat(80));

    const results = new TestResults();

    for (const suite of this.suites) {
      await suite.run(results);
    }

    results.printSummary();

    // 保存测试报告
    await this.saveReport(results.getSummary());

    return results.getSummary();
  }

  async saveReport(summary) {
    const reportDir = path.join(process.cwd(), 'tests', 'reports');
    await fs.mkdir(reportDir, { recursive: true });

    const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
    const reportFile = path.join(reportDir, `test-report-${timestamp}.json`);

    await fs.writeFile(reportFile, JSON.stringify(summary, null, 2), 'utf-8');
    console.log(`\n测试报告已保存: ${reportFile}\n`);
  }
}
