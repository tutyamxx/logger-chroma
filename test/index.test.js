import { jest } from '@jest/globals';
import util from 'util';

// --| Mock emoji detection to avoid ESM/CommonJS dependency conflicts
jest.unstable_mockModule('contains-emoji', () => ({
    default: (input) => /\p{Extended_Pictographic}/u.test(input)
}));

const { default: loggerChroma } = await import('../index.js');

const stripAnsi = (str) => str.replace(/\u001b\[[0-9;]*m/g, '');

describe('Logger Chroma Unit Tests', () => {
    let logSpy;
    let originalTimestampEnabled;
    let originalLevelColors;

    beforeEach(() => {
        logSpy = jest.spyOn(console, 'log').mockImplementation(() => {});

        originalTimestampEnabled = loggerChroma.config.timestampEnabled;
        originalLevelColors = loggerChroma.config.levelColors;
    });

    afterEach(() => {
        loggerChroma.config.timestampEnabled = originalTimestampEnabled;
        loggerChroma.config.levelColors = originalLevelColors;

        jest.restoreAllMocks();
        jest.useRealTimers();
    });

    describe('Module Exports', () => {
        test('Should expose a logger object', () => {
            expect(typeof loggerChroma).toBe('object');
            expect(loggerChroma).not.toBeNull();
        });

        test.each(['info', 'warn', 'error', 'debug', 'group'])('Should expose the "%s" function', (method) => {
            expect(typeof loggerChroma[method]).toBe('function');
        });

        test('Should expose the default configuration', () => {
            expect(loggerChroma.config).toBeDefined();
            expect(loggerChroma.config.timestampEnabled).toBe(true);
            expect(loggerChroma.config.levelColors).toBeDefined();
        });

        test.each([
            ['info', 'INFO'],
            ['warn', 'WARN'],
            ['error', 'ERROR'],
            ['debug', 'DEBUG']
        ])('Should expose the configuration for "%s"', (level, label) => {
            const config = loggerChroma.config.levelColors[level];

            expect(config.label).toBe(label);
            expect(typeof config.color).toBe('function');
        });
    });

    describe('Basic Logging', () => {
        test('Should log a simple info message with the correct label', () => {
            loggerChroma.info('Hello World');

            const output = stripAnsi(logSpy.mock.calls[0][0]);

            expect(output).toContain('[INFO]');
            expect(output).toContain('Hello World');
        });

        test('Should include custom emojis and maintain alignment', () => {
            loggerChroma.info('Message A', '🚀');
            loggerChroma.info('Message B', '🔥');

            const outA = stripAnsi(logSpy.mock.calls[0][0]);
            const outB = stripAnsi(logSpy.mock.calls[1][0]);

            expect(outA.indexOf('[INFO]')).toBe(outB.indexOf('[INFO]'));
        });

        test.each([
            ['info', 'INFO'],
            ['warn', 'WARN'],
            ['error', 'ERROR'],
            ['debug', 'DEBUG']
        ])('Should log "%s" messages with the correct label', (level, label) => {
            loggerChroma[level]('Test message');

            const output = stripAnsi(logSpy.mock.calls[0][0]);

            expect(logSpy).toHaveBeenCalledTimes(1);
            expect(output).toContain(`[${label}] Test message`);
        });

        test.each([
            ['info', 'INFO'],
            ['warn', 'WARN'],
            ['error', 'ERROR'],
            ['debug', 'DEBUG']
        ])('Should support emojis for the "%s" level', (level, label) => {
            loggerChroma[level]('🚀', 'Test message');

            const output = stripAnsi(logSpy.mock.calls[0][0]);

            expect(output).toContain(`🚀 [${label}] Test message`);
        });

        test.each([
            ['info', 'INFO'],
            ['warn', 'WARN'],
            ['error', 'ERROR'],
            ['debug', 'DEBUG']
        ])('Should support multiple arguments for "%s"', (level, label) => {
            loggerChroma[level]('Value:', 123, true, null, undefined);

            const output = stripAnsi(logSpy.mock.calls[0][0]);

            expect(output).toContain(`[${label}] Value: 123 true null undefined`);
        });

        test('Should log all levels independently', () => {
            loggerChroma.info('Information');
            loggerChroma.warn('Warning');
            loggerChroma.error('Failure');
            loggerChroma.debug('Debugging');

            expect(logSpy).toHaveBeenCalledTimes(4);
            expect(stripAnsi(logSpy.mock.calls[0][0])).toContain('[INFO] Information');
            expect(stripAnsi(logSpy.mock.calls[1][0])).toContain('[WARN] Warning');
            expect(stripAnsi(logSpy.mock.calls[2][0])).toContain('[ERROR] Failure');
            expect(stripAnsi(logSpy.mock.calls[3][0])).toContain('[DEBUG] Debugging');
        });
    });

    describe('Timestamp Formatting', () => {
        test('Should generate a correctly formatted UTC timestamp', () => {
            jest.useFakeTimers();
            jest.setSystemTime(new Date('2026-12-08T12:34:56.789Z'));

            loggerChroma.info('Timestamp test');

            const output = stripAnsi(logSpy.mock.calls[0][0]);

            expect(output).toBe('[2026-12-08 12:34:56] [INFO] Timestamp test');
        });

        test('Should omit milliseconds from timestamps', () => {
            jest.useFakeTimers();
            jest.setSystemTime(new Date('2026-01-01T00:00:00.999Z'));

            loggerChroma.info('New year');

            const output = stripAnsi(logSpy.mock.calls[0][0]);

            expect(output).toBe('[2026-01-01 00:00:00] [INFO] New year');
            expect(output).not.toContain('.999');
        });

        test('Should respect timestampEnabled being disabled', () => {
            loggerChroma.config.timestampEnabled = false;

            loggerChroma.info('No timestamp');

            const output = stripAnsi(logSpy.mock.calls[0][0]);

            expect(output).not.toMatch(/^\[\d{4}-\d{2}-\d{2}/);
            expect(output).toBe('[INFO] No timestamp');
        });

        test.each([
            ['info', 'INFO'],
            ['warn', 'WARN'],
            ['error', 'ERROR'],
            ['debug', 'DEBUG']
        ])('Should omit timestamps for "%s" when disabled', (level, label) => {
            loggerChroma.config.timestampEnabled = false;

            loggerChroma[level]('Test message');

            expect(stripAnsi(logSpy.mock.calls[0][0])).toBe(`[${label}] Test message`);
        });

        test.each([false, null, undefined, 0, ''])('Should omit timestamps for falsy configuration "%s"', (value) => {
            loggerChroma.config.timestampEnabled = value;

            loggerChroma.info('No timestamp');

            expect(stripAnsi(logSpy.mock.calls[0][0])).toBe('[INFO] No timestamp');
        });

        test('Should omit timestamps from group headers and footers', () => {
            loggerChroma.config.timestampEnabled = false;

            loggerChroma.group('Group', () => {
                loggerChroma.info('Inside');
            });

            expect(stripAnsi(logSpy.mock.calls[0][0])).toBe('┌─ Group');
            expect(stripAnsi(logSpy.mock.calls[1][0])).toBe('│ [INFO] Inside');
            expect(stripAnsi(logSpy.mock.calls[2][0])).toBe('└─ End Group');
        });

        test('Should include timestamps in group headers and footers', () => {
            jest.useFakeTimers();
            jest.setSystemTime(new Date('2026-12-08T10:20:30.000Z'));

            loggerChroma.group('Group', () => {
                loggerChroma.info('Inside');
            });

            expect(stripAnsi(logSpy.mock.calls[0][0])).toBe('[2026-12-08 10:20:30] ┌─ Group');
            expect(stripAnsi(logSpy.mock.calls[1][0])).toBe('[2026-12-08 10:20:30] │ [INFO] Inside');
            expect(stripAnsi(logSpy.mock.calls[2][0])).toBe('[2026-12-08 10:20:30] └─ End Group');
        });

        test('Should support re-enabling timestamps', () => {
            loggerChroma.config.timestampEnabled = false;
            loggerChroma.info('Disabled');

            loggerChroma.config.timestampEnabled = true;
            loggerChroma.info('Enabled');

            expect(stripAnsi(logSpy.mock.calls[0][0])).toBe('[INFO] Disabled');
            expect(stripAnsi(logSpy.mock.calls[1][0])).toMatch(/^\[\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}\] \[INFO\] Enabled$/);
        });

        test('Should use the group opening timestamp for its footer', () => {
            jest.useFakeTimers();
            jest.setSystemTime(new Date('2026-12-08T10:00:00.000Z'));

            loggerChroma.group('Timed Group', () => {
                jest.setSystemTime(new Date('2026-12-08T10:00:05.000Z'));

                loggerChroma.info('Inside');
            });

            expect(stripAnsi(logSpy.mock.calls[0][0])).toBe('[2026-12-08 10:00:00] ┌─ Timed Group');
            expect(stripAnsi(logSpy.mock.calls[1][0])).toBe('[2026-12-08 10:00:05] │ [INFO] Inside');
            expect(stripAnsi(logSpy.mock.calls[2][0])).toBe('[2026-12-08 10:00:00] └─ End Timed Group');
        });
    });

    describe('Configuration & Fallbacks', () => {
        test('Should respect a custom level label and color function', () => {
            loggerChroma.config.timestampEnabled = false;

            const color = jest.fn(text => `<${text}>`);

            loggerChroma.config.levelColors = {
                ...originalLevelColors,
                info: {
                    color,
                    label: 'CUSTOM'
                }
            };

            loggerChroma.info('Custom configuration');

            expect(color).toHaveBeenCalledWith('[CUSTOM]');
            expect(logSpy).toHaveBeenCalledWith('<[CUSTOM]> Custom configuration');
        });

        test.each([
            ['info', 'INFO'],
            ['warn', 'WARN'],
            ['error', 'ERROR'],
            ['debug', 'DEBUG']
        ])('Should use the fallback configuration for missing "%s" level', (level, label) => {
            loggerChroma.config.timestampEnabled = false;
            loggerChroma.config.levelColors = {};

            loggerChroma[level]('Fallback message');

            expect(logSpy).toHaveBeenCalledWith(`[${label}] Fallback message`);
        });

        test.each([null, undefined])('Should handle nullish levelColors configuration "%s"', (value) => {
            loggerChroma.config.timestampEnabled = false;
            loggerChroma.config.levelColors = value;

            loggerChroma.info('Fallback message');

            expect(logSpy).toHaveBeenCalledWith('[INFO] Fallback message');
        });

        test.each([null, undefined])('Should handle nullish individual level configuration "%s"', (value) => {
            loggerChroma.config.timestampEnabled = false;

            loggerChroma.config.levelColors = {
                ...originalLevelColors,
                info: value
            };

            loggerChroma.info('Fallback message');

            expect(logSpy).toHaveBeenCalledWith('[INFO] Fallback message');
        });

        test('Should allow independent configuration for each log level', () => {
            loggerChroma.config.timestampEnabled = false;

            loggerChroma.config.levelColors = {
                info: { color: text => text, label: 'I' },
                warn: { color: text => text, label: 'W' },
                error: { color: text => text, label: 'E' },
                debug: { color: text => text, label: 'D' }
            };

            loggerChroma.info('One');
            loggerChroma.warn('Two');
            loggerChroma.error('Three');
            loggerChroma.debug('Four');

            expect(logSpy.mock.calls).toEqual([
                ['[I] One'],
                ['[W] Two'],
                ['[E] Three'],
                ['[D] Four']
            ]);
        });
    });

    describe('Grouping & Hierarchy', () => {
        test('Should render group brackets and nested pipes correctly', () => {
            loggerChroma.group('My Group', () => {
                loggerChroma.info('Inside Log');
            });

            const header = stripAnsi(logSpy.mock.calls[0][0]);
            const body = stripAnsi(logSpy.mock.calls[1][0]);
            const footer = stripAnsi(logSpy.mock.calls[2][0]);

            expect(header).toContain('┌─ My Group');
            expect(body).toContain('│');
            expect(body).toContain('Inside Log');
            expect(footer).toContain('└─ End My Group');
            expect(header.indexOf('┌')).toBe(body.indexOf('│'));
        });

        test('Should support deep nesting with multiple pipes', () => {
            loggerChroma.group('L1', () => {
                loggerChroma.group('L2', () => {
                    loggerChroma.info('Deep');
                });
            });

            const deepLog = stripAnsi(logSpy.mock.calls[2][0]);
            const pipeCount = (deepLog.match(/│/g) || []).length;

            expect(pipeCount).toBe(2);
            expect(deepLog).toContain('Deep');
        });

        test('Should execute the group callback exactly once', () => {
            const callback = jest.fn();

            loggerChroma.group('Group', callback);

            expect(callback).toHaveBeenCalledTimes(1);
            expect(logSpy).toHaveBeenCalledTimes(2);
        });

        test('Should not throw if groupCallback is not a function', () => {
            expect(() => loggerChroma.group('Empty Group', null)).not.toThrow();
            expect(logSpy).toHaveBeenCalledTimes(2);
        });

        test.each([null, undefined, false, true, 0, 123, '', 'not-a-function', {}, []])('Should handle non-function group callback "%s"', (callback) => {
            loggerChroma.config.timestampEnabled = false;

            expect(() => loggerChroma.group('Group', callback)).not.toThrow();

            expect(logSpy.mock.calls).toEqual([
                ['┌─ Group'],
                ['└─ End Group']
            ]);
        });

        test('Should handle a missing group callback', () => {
            loggerChroma.config.timestampEnabled = false;

            loggerChroma.group('Empty');

            expect(logSpy.mock.calls).toEqual([
                ['┌─ Empty'],
                ['└─ End Empty']
            ]);
        });

        test('Should handle an empty group title', () => {
            loggerChroma.config.timestampEnabled = false;

            loggerChroma.group('');

            expect(logSpy.mock.calls).toEqual([
                ['┌─ '],
                ['└─ End ']
            ]);
        });

        test.each([
            [null, 'null'],
            [undefined, 'undefined'],
            [123, '123'],
            [false, 'false']
        ])('Should format non-string group title "%s"', (title, expected) => {
            loggerChroma.config.timestampEnabled = false;

            loggerChroma.group(title);

            expect(logSpy.mock.calls).toEqual([
                [`┌─ ${expected}`],
                [`└─ End ${expected}`]
            ]);
        });

        test('Should preserve emojis in group titles', () => {
            loggerChroma.config.timestampEnabled = false;

            loggerChroma.group('🚀 Deployment');

            expect(logSpy.mock.calls).toEqual([
                ['┌─ 🚀 Deployment'],
                ['└─ End 🚀 Deployment']
            ]);
        });

        test('Should restore indentation after a group completes', () => {
            loggerChroma.config.timestampEnabled = false;

            loggerChroma.group('Group', () => {
                loggerChroma.info('Inside');
            });

            loggerChroma.info('Outside');

            expect(stripAnsi(logSpy.mock.calls[1][0])).toBe('│ [INFO] Inside');
            expect(stripAnsi(logSpy.mock.calls[3][0])).toBe('[INFO] Outside');
        });

        test('Should restore parent indentation after nested groups complete', () => {
            loggerChroma.config.timestampEnabled = false;

            loggerChroma.group('Outer', () => {
                loggerChroma.info('Before');

                loggerChroma.group('Inner', () => {
                    loggerChroma.info('Deep');
                });

                loggerChroma.info('After');
            });

            loggerChroma.info('Outside');

            expect(logSpy.mock.calls.map(([message]) => stripAnsi(message))).toEqual([
                '┌─ Outer',
                '│ [INFO] Before',
                '│ ┌─ Inner',
                '│ │ [INFO] Deep',
                '│ └─ End Inner',
                '│ [INFO] After',
                '└─ End Outer',
                '[INFO] Outside'
            ]);
        });

        test('Should handle multiple sequential groups', () => {
            loggerChroma.config.timestampEnabled = false;

            loggerChroma.group('First', () => {
                loggerChroma.info('One');
            });

            loggerChroma.group('Second', () => {
                loggerChroma.info('Two');
            });

            expect(logSpy.mock.calls.map(([message]) => stripAnsi(message))).toEqual([
                '┌─ First',
                '│ [INFO] One',
                '└─ End First',
                '┌─ Second',
                '│ [INFO] Two',
                '└─ End Second'
            ]);
        });

        test('Should handle deeply nested groups', () => {
            loggerChroma.config.timestampEnabled = false;

            const nest = (depth) => {
                if (depth === 0) {
                    loggerChroma.info('Deep message');
                    return;
                }

                loggerChroma.group(`Level ${depth}`, () => {
                    nest(depth - 1);
                });
            };

            nest(10);

            const output = stripAnsi(logSpy.mock.calls[10][0]);

            expect(output).toBe(`${'│ '.repeat(10)}[INFO] Deep message`);
            expect(logSpy).toHaveBeenCalledTimes(21);
        });

        test('Should support all log levels inside groups', () => {
            loggerChroma.config.timestampEnabled = false;

            loggerChroma.group('All Levels', () => {
                loggerChroma.info('Information');
                loggerChroma.warn('Warning');
                loggerChroma.error('Error');
                loggerChroma.debug('Debug');
            });

            expect(logSpy.mock.calls.map(([message]) => stripAnsi(message))).toEqual([
                '┌─ All Levels',
                '│ [INFO] Information',
                '│ [WARN] Warning',
                '│ [ERROR] Error',
                '│ [DEBUG] Debug',
                '└─ End All Levels'
            ]);
        });

        test('Should support emojis inside nested groups', () => {
            loggerChroma.config.timestampEnabled = false;

            loggerChroma.group('Outer', () => {
                loggerChroma.group('Inner', () => {
                    loggerChroma.info('🚀', 'Message');
                });
            });

            expect(stripAnsi(logSpy.mock.calls[2][0])).toBe('│ │ 🚀 [INFO] Message');
        });

        test('Should restore depth after a nested group without a callback', () => {
            loggerChroma.config.timestampEnabled = false;

            loggerChroma.group('Outer', () => {
                loggerChroma.group('Empty');

                loggerChroma.info('After empty group');
            });

            expect(logSpy.mock.calls.map(([message]) => stripAnsi(message))).toEqual([
                '┌─ Outer',
                '│ ┌─ Empty',
                '│ └─ End Empty',
                '│ [INFO] After empty group',
                '└─ End Outer'
            ]);
        });
    });

    describe('Data Formatting', () => {
        test('Should pretty print objects using util.inspect', () => {
            const data = { id: 123, status: 'ok' };

            loggerChroma.info('Data:', data);

            const output = stripAnsi(logSpy.mock.calls[0][0]);

            expect(output).toContain('id: 123');
            expect(output).toContain("status: 'ok'");
        });

        test('Should call util.inspect with colors and unlimited depth', () => {
            const data = { id: 123 };
            const inspectSpy = jest.spyOn(util, 'inspect');

            loggerChroma.info(data);

            expect(inspectSpy).toHaveBeenCalledWith(data, { colors: true, depth: null });
        });

        test('Should handle null and undefined arguments safely', () => {
            loggerChroma.info('Values:', null, undefined);

            const output = stripAnsi(logSpy.mock.calls[0][0]);

            // --| Matches [YYYY-MM-DD HH:mm:ss] followed by the expected message
            const timestampRegex = /^\[\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}\]/;

            expect(output).toMatch(timestampRegex);
            expect(output).toContain('[INFO] Values: null undefined');
        });

        test.each([
            ['Hello', 'Hello'],
            [123, '123'],
            [-123, '-123'],
            [0, '0'],
            [1.5, '1.5'],
            [true, 'true'],
            [false, 'false'],
            [null, 'null'],
            [undefined, 'undefined'],
            [NaN, 'NaN'],
            [Infinity, 'Infinity'],
            [-Infinity, '-Infinity'],
            [BigInt(123), '123']
        ])('Should format primitive argument "%s"', (input, expected) => {
            loggerChroma.config.timestampEnabled = false;

            loggerChroma.info(input);

            expect(stripAnsi(logSpy.mock.calls[0][0])).toBe(`[INFO] ${expected}`);
        });

        test('Should handle mixed primitive arguments', () => {
            loggerChroma.config.timestampEnabled = false;

            loggerChroma.info('Values:', 0, false, null, undefined, 123);

            expect(stripAnsi(logSpy.mock.calls[0][0])).toBe('[INFO] Values: 0 false null undefined 123');
        });

        test('Should handle empty string arguments', () => {
            loggerChroma.config.timestampEnabled = false;

            loggerChroma.info('');

            expect(stripAnsi(logSpy.mock.calls[0][0])).toBe('[INFO] ');
        });

        test('Should handle missing arguments', () => {
            loggerChroma.config.timestampEnabled = false;

            loggerChroma.info();

            expect(logSpy).toHaveBeenCalledTimes(1);
            expect(stripAnsi(logSpy.mock.calls[0][0])).toBe('[INFO] ');
        });

        test('Should preserve whitespace within string arguments', () => {
            loggerChroma.config.timestampEnabled = false;

            loggerChroma.info('  Hello   World  ');

            expect(stripAnsi(logSpy.mock.calls[0][0])).toBe('[INFO]   Hello   World  ');
        });

        test('Should preserve argument ordering', () => {
            loggerChroma.config.timestampEnabled = false;

            loggerChroma.info('First', 'Second', 'Third', 123);

            expect(stripAnsi(logSpy.mock.calls[0][0])).toBe('[INFO] First Second Third 123');
        });

        test('Should throw for unsupported Symbol arguments', () => {
            expect(() => loggerChroma.info(Symbol('example'))).toThrow(TypeError);
        });

        test('Should handle function arguments', () => {
            const callback = function example() {};

            loggerChroma.info(callback);

            expect(stripAnsi(logSpy.mock.calls[0][0])).toContain('function example()');
        });

        test('Should format empty objects', () => {
            loggerChroma.config.timestampEnabled = false;

            loggerChroma.info({});

            expect(stripAnsi(logSpy.mock.calls[0][0])).toBe('[INFO] {}');
        });

        test('Should format empty arrays', () => {
            loggerChroma.config.timestampEnabled = false;

            loggerChroma.info([]);

            expect(stripAnsi(logSpy.mock.calls[0][0])).toBe('[INFO] []');
        });

        test('Should format arrays of primitive values', () => {
            loggerChroma.config.timestampEnabled = false;

            loggerChroma.info([1, 2, 3]);

            expect(stripAnsi(logSpy.mock.calls[0][0])).toBe('[INFO] [ 1, 2, 3 ]');
        });

        test('Should format nested objects', () => {
            const data = {
                user: {
                    profile: {
                        id: 123,
                        name: 'Alex'
                    }
                }
            };

            loggerChroma.info(data);

            const output = stripAnsi(logSpy.mock.calls[0][0]);

            expect(output).toContain('user:');
            expect(output).toContain('profile:');
            expect(output).toContain('id: 123');
            expect(output).toContain("name: 'Alex'");
        });

        test('Should format deeply nested objects without truncating depth', () => {
            let data = { value: 'deep-value' };

            for (let index = 0; index < 10; index++) {
                data = { nested: data };
            }

            loggerChroma.info(data);

            const output = stripAnsi(logSpy.mock.calls[0][0]);

            expect(output).toContain('deep-value');
            expect(output).not.toContain('[Object]');
        });

        test('Should format objects containing null and undefined', () => {
            loggerChroma.info({ first: null, second: undefined });

            const output = stripAnsi(logSpy.mock.calls[0][0]);

            expect(output).toContain('first: null');
            expect(output).toContain('second: undefined');
        });

        test('Should format multiple object arguments', () => {
            loggerChroma.info({ id: 1 }, { id: 2 });

            const output = stripAnsi(logSpy.mock.calls[0][0]);

            expect(output).toContain('{ id: 1 }');
            expect(output).toContain('{ id: 2 }');
        });

        test('Should format Date objects', () => {
            loggerChroma.info(new Date('2026-12-08T12:00:00.000Z'));

            expect(stripAnsi(logSpy.mock.calls[0][0])).toContain('2026-12-08T12:00:00.000Z');
        });

        test('Should format Map objects', () => {
            loggerChroma.info(new Map([['key', 'value']]));

            const output = stripAnsi(logSpy.mock.calls[0][0]);

            expect(output).toContain('Map(1)');
            expect(output).toContain("'key' => 'value'");
        });

        test('Should format Set objects', () => {
            loggerChroma.info(new Set([1, 2, 3]));

            const output = stripAnsi(logSpy.mock.calls[0][0]);

            expect(output).toContain('Set(3)');
            expect(output).toContain('1, 2, 3');
        });

        test('Should format regular expressions', () => {
            loggerChroma.info(/example/gi);

            expect(stripAnsi(logSpy.mock.calls[0][0])).toContain('/example/gi');
        });

        test('Should format Error objects', () => {
            loggerChroma.error(new Error('Something went wrong'));

            expect(stripAnsi(logSpy.mock.calls[0][0])).toContain('Error: Something went wrong');
        });

        test('Should format circular object references', () => {
            const data = { name: 'Circular' };

            data.self = data;

            expect(() => loggerChroma.info(data)).not.toThrow();
            expect(stripAnsi(logSpy.mock.calls[0][0])).toContain('Circular');
        });

        test('Should format Buffer objects', () => {
            loggerChroma.info(Buffer.from('Hello'));

            expect(stripAnsi(logSpy.mock.calls[0][0])).toContain('<Buffer 48 65 6c 6c 6f>');
        });

        test('Should format objects with a null prototype', () => {
            const data = Object.create(null);

            data.id = 123;

            loggerChroma.info(data);

            expect(stripAnsi(logSpy.mock.calls[0][0])).toContain('id: 123');
        });

        test('Should respect custom util.inspect implementations', () => {
            const data = {
                [util.inspect.custom]() {
                    return 'Custom inspected value';
                }
            };

            loggerChroma.info(data);

            expect(stripAnsi(logSpy.mock.calls[0][0])).toContain('Custom inspected value');
        });

        test('Should not mutate logged objects', () => {
            const data = { id: 123, nested: { active: true } };
            const copy = JSON.parse(JSON.stringify(data));

            loggerChroma.info(data);

            expect(data).toEqual(copy);
        });
    });

    describe('Emoji & Argument Detection', () => {
        test('Should detect emoji as the first argument', () => {
            loggerChroma.info('🚀', 'Server started');

            expect(stripAnsi(logSpy.mock.calls[0][0])).toContain('🚀 [INFO] Server started');
        });

        test('Should detect emoji as the second argument', () => {
            loggerChroma.info('Connected to DB', '✅');

            expect(stripAnsi(logSpy.mock.calls[0][0])).toContain('✅ [INFO] Connected to DB');
        });

        test('Should NOT treat a number as an emoji when passed as second argument', () => {
            loggerChroma.info('Port number:', 3000);

            expect(stripAnsi(logSpy.mock.calls[0][0])).toContain('[INFO] Port number: 3000');
        });

        test('Should handle multiple arguments correctly with an emoji', () => {
            loggerChroma.info('User', '👤', { id: 1 }, 'logged in');

            expect(stripAnsi(logSpy.mock.calls[0][0])).toContain('👤 [INFO] User { id: 1 } logged in');
        });

        test.each(['🚀', '🔥', '😀', '👤', '🔒', '🎉', '💪', '✅'])('Should detect emoji "%s" as the first argument', (emoji) => {
            loggerChroma.config.timestampEnabled = false;

            loggerChroma.info(emoji, 'Message');

            expect(stripAnsi(logSpy.mock.calls[0][0])).toBe(`${emoji} [INFO] Message`);
        });

        test.each(['🚀', '🔥', '😀', '👤', '🔒', '🎉', '💪', '✅'])('Should detect emoji "%s" as the second argument', (emoji) => {
            loggerChroma.config.timestampEnabled = false;

            loggerChroma.info('Message', emoji);

            expect(stripAnsi(logSpy.mock.calls[0][0])).toBe(`${emoji} [INFO] Message`);
        });

        test('Should prioritize the first emoji argument', () => {
            loggerChroma.config.timestampEnabled = false;

            loggerChroma.info('🚀', '🔥', 'Message');

            expect(stripAnsi(logSpy.mock.calls[0][0])).toBe('🚀 [INFO] 🔥 Message');
        });

        test('Should remove all arguments equal to the selected emoji', () => {
            loggerChroma.config.timestampEnabled = false;

            loggerChroma.info('🚀', 'Message', '🚀', '🚀');

            expect(stripAnsi(logSpy.mock.calls[0][0])).toBe('🚀 [INFO] Message');
        });

        test('Should preserve emojis beyond the first two arguments', () => {
            loggerChroma.config.timestampEnabled = false;

            loggerChroma.info('First', 'Second', '🚀');

            expect(stripAnsi(logSpy.mock.calls[0][0])).toBe('[INFO] First Second 🚀');
        });

        test('Should detect strings containing both text and emojis', () => {
            loggerChroma.config.timestampEnabled = false;

            loggerChroma.info('Status 🚀', 'Message');

            expect(stripAnsi(logSpy.mock.calls[0][0])).toBe('Status 🚀 [INFO] Message');
        });

        test('Should handle emoji-only arguments', () => {
            loggerChroma.config.timestampEnabled = false;

            loggerChroma.info('🚀');

            expect(stripAnsi(logSpy.mock.calls[0][0])).toBe('🚀 [INFO] ');
        });

        test.each([
            [123, '123'],
            [null, 'null'],
            [undefined, 'undefined'],
            [{ id: 1 }, '{ id: 1 }']
        ])('Should detect an emoji after argument "%s"', (input, expected) => {
            loggerChroma.config.timestampEnabled = false;

            loggerChroma.info(input, '🚀');

            expect(stripAnsi(logSpy.mock.calls[0][0])).toBe(`🚀 [INFO] ${expected}`);
        });

        test('Should not detect emojis contained inside objects as custom emojis', () => {
            loggerChroma.config.timestampEnabled = false;

            loggerChroma.info({ emoji: '🚀' });

            expect(stripAnsi(logSpy.mock.calls[0][0])).toBe("[INFO] { emoji: '🚀' }");
        });

        test('Should preserve strings without emojis', () => {
            loggerChroma.config.timestampEnabled = false;

            loggerChroma.info('First', 'Second');

            expect(stripAnsi(logSpy.mock.calls[0][0])).toBe('[INFO] First Second');
        });
    });

    describe('Multiline Formatting', () => {
        test('Should handle multi-line strings by adding pipes to every line', () => {
            loggerChroma.group('MultiLine', () => {
                loggerChroma.info('Line 1\nLine 2');
            });

            const output = stripAnsi(logSpy.mock.calls[1][0]);
            const lines = output.split('\n');

            expect(lines[0]).toContain('│');
            expect(lines[0]).toContain('Line 1');
            expect(lines[1]).toContain('│');
            expect(lines[1]).toContain('Line 2');
        });

        test.each([
            ['First\nSecond\nThird', '[INFO] First\n[INFO] Second\n[INFO] Third'],
            ['First\n\nThird', '[INFO] First\n[INFO] \n[INFO] Third'],
            ['Message\n', '[INFO] Message\n[INFO] '],
            ['\nMessage', '[INFO] \n[INFO] Message'],
            ['First\r\nSecond', '[INFO] First\r\n[INFO] Second']
        ])('Should correctly format multiline input "%s"', (input, expected) => {
            loggerChroma.config.timestampEnabled = false;

            loggerChroma.info(input);

            expect(stripAnsi(logSpy.mock.calls[0][0])).toBe(expected);
        });

        test('Should prefix every multiline message with the selected emoji', () => {
            loggerChroma.config.timestampEnabled = false;

            loggerChroma.info('🚀', 'First\nSecond');

            expect(stripAnsi(logSpy.mock.calls[0][0])).toBe('🚀 [INFO] First\n🚀 [INFO] Second');
        });

        test('Should prefix every line of multiline object output', () => {
            loggerChroma.config.timestampEnabled = false;

            const data = {
                first: 'A'.repeat(100),
                second: 'B'.repeat(100)
            };

            loggerChroma.info(data);

            const lines = stripAnsi(logSpy.mock.calls[0][0]).split('\n');

            expect(lines.length).toBeGreaterThan(1);

            lines.forEach(line => {
                expect(line.startsWith('[INFO] ')).toBe(true);
            });
        });

        test('Should prefix multiline output inside deeply nested groups', () => {
            loggerChroma.config.timestampEnabled = false;

            loggerChroma.group('Outer', () => {
                loggerChroma.group('Inner', () => {
                    loggerChroma.info('First\nSecond');
                });
            });

            expect(stripAnsi(logSpy.mock.calls[2][0])).toBe('│ │ [INFO] First\n│ │ [INFO] Second');
        });

        test('Should log multiline messages through a single console call', () => {
            loggerChroma.info('First\nSecond\nThird');

            expect(logSpy).toHaveBeenCalledTimes(1);
        });
    });

    describe('Internal Defensive Branches', () => {
        test('Should suppress logging when formattedMessage is falsy', () => {
            loggerChroma.config.timestampEnabled = false;

            const originalJoin = Array.prototype.join;

            const joinSpy = jest.spyOn(Array.prototype, 'join').mockImplementation(function (separator) {
                if (separator === '\n' && this.length === 1 && typeof this[0] === 'string' && stripAnsi(this[0]) === '[INFO] Suppressed message') {
                    return '';
                }

                return originalJoin.call(this, separator);
            });

            try {
                loggerChroma.info('Suppressed message');
            } finally {
                joinSpy.mockRestore();
            }

            expect(logSpy).not.toHaveBeenCalled();
        });

        test.each([null, undefined])('Should suppress logging when message formatting returns "%s"', (value) => {
            loggerChroma.config.timestampEnabled = false;

            const originalJoin = Array.prototype.join;

            const joinSpy = jest.spyOn(Array.prototype, 'join').mockImplementation(function (separator) {
                if (separator === ' ' && this.length === 1 && this[0] === 'Suppressed message') {
                    return value;
                }

                return originalJoin.call(this, separator);
            });

            try {
                loggerChroma.info('Suppressed message');
            } finally {
                joinSpy.mockRestore();
            }

            expect(logSpy).not.toHaveBeenCalled();
        });

        test('Should continue logging after a suppressed message', () => {
            loggerChroma.config.timestampEnabled = false;

            const originalJoin = Array.prototype.join;

            const joinSpy = jest.spyOn(Array.prototype, 'join').mockImplementation(function (separator) {
                if (separator === '\n' && this.length === 1 && typeof this[0] === 'string' && stripAnsi(this[0]) === '[INFO] Suppressed') {
                    return '';
                }

                return originalJoin.call(this, separator);
            });

            try {
                loggerChroma.info('Suppressed');
            } finally {
                joinSpy.mockRestore();
            }

            loggerChroma.info('Visible');

            expect(logSpy).toHaveBeenCalledTimes(1);
            expect(stripAnsi(logSpy.mock.calls[0][0])).toBe('[INFO] Visible');
        });
    });

    describe('Repeated Execution & Large Inputs', () => {
        test('Should consistently format repeated messages', () => {
            loggerChroma.config.timestampEnabled = false;

            for (let index = 0; index < 10; index++) {
                loggerChroma.info('Repeated message');
            }

            expect(logSpy).toHaveBeenCalledTimes(10);

            logSpy.mock.calls.forEach(([message]) => {
                expect(stripAnsi(message)).toBe('[INFO] Repeated message');
            });
        });

        test('Should handle large string arguments', () => {
            loggerChroma.config.timestampEnabled = false;

            const message = 'A'.repeat(10000);

            loggerChroma.info(message);

            expect(stripAnsi(logSpy.mock.calls[0][0])).toBe(`[INFO] ${message}`);
        });

        test('Should handle a large number of arguments', () => {
            loggerChroma.config.timestampEnabled = false;

            const args = Array.from({ length: 100 }, (_, index) => index);

            loggerChroma.info(...args);

            expect(stripAnsi(logSpy.mock.calls[0][0])).toBe(`[INFO] ${args.join(' ')}`);
        });

        test('Should handle a large number of multiline messages', () => {
            loggerChroma.config.timestampEnabled = false;

            const message = Array.from({ length: 100 }, (_, index) => `Line ${index}`).join('\n');

            loggerChroma.info(message);

            const lines = stripAnsi(logSpy.mock.calls[0][0]).split('\n');

            expect(lines).toHaveLength(100);

            lines.forEach((line, index) => {
                expect(line).toBe(`[INFO] Line ${index}`);
            });
        });

        test('Should maintain correct depth across repeated groups', () => {
            loggerChroma.config.timestampEnabled = false;

            for (let index = 0; index < 10; index++) {
                loggerChroma.group(`Group ${index}`, () => {
                    loggerChroma.info('Inside');
                });
            }

            loggerChroma.info('Outside');

            expect(logSpy).toHaveBeenCalledTimes(31);
            expect(stripAnsi(logSpy.mock.calls[30][0])).toBe('[INFO] Outside');
        });
    });
});
