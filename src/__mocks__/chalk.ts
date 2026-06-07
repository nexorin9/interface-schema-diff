// Mock for ESM-only chalk module
// Supports method chaining like chalk.bgRed.white('text')

const styles: Record<string, number> = {
  reset: 0,
  bold: 1,
  dim: 2,
  italic: 3,
  underline: 4,
  inverse: 7,
  strikethrough: 9,
  black: 30,
  red: 31,
  green: 32,
  yellow: 33,
  blue: 34,
  magenta: 35,
  cyan: 36,
  white: 37,
  gray: 90,
  bgBlack: 41,
  bgRed: 41,
  bgGreen: 42,
  bgYellow: 43,
  bgBlue: 44,
  bgMagenta: 45,
  bgCyan: 46,
  bgWhite: 47,
  blackBright: 90,
  redBright: 91,
  greenBright: 92,
  yellowBright: 93,
  blueBright: 94,
  magentaBright: 95,
  cyanBright: 96,
  whiteBright: 97,
  bgBlackBright: 100,
  bgRedBright: 101,
  bgGreenBright: 102,
  bgYellowBright: 103,
  bgBlueBright: 104,
  bgMagentaBright: 105,
  bgCyanBright: 106,
  hidden: 8,
};

type ChalkMethod = (...args: string[]) => string;

// Create a styler function that applies ANSI codes
function styler(openCodes: number[], closeCodes: number[] = [0]): ChalkMethod {
  const open = openCodes.join(';');
  const close = closeCodes.join(';');
  return (text: string) => {
    if (typeof text === 'undefined') {
      return '';
    }
    return `\u001b[${open}m${text}\u001b[${close}m`;
  };
}

// Create a chainable chalk color
function createColor(colorName: string): ChalkMethod & { [key: string]: ChalkMethod } {
  const baseCode = styles[colorName] || 0;
  const fn = ((...args: string[]) => {
    const text = args.join(' ');
    return `\u001b[${baseCode}m${text}\u001b[0m`;
  }) as ChalkMethod & { [key: string]: ChalkMethod };

  // Make it chainable by adding all color methods
  for (const [name, code] of Object.entries(styles)) {
    fn[name] = ((text: string) => {
      if (typeof text === 'undefined') {
        return fn;
      }
      return `\u001b[${code}m${text}\u001b[0m`;
    }) as ChalkMethod;
  }

  return fn;
}

// Build chalk object with all methods
const chalk: Record<string, ChalkMethod> & {
  level: number;
  enabled: boolean;
  supportsColor: boolean;
  stdout: { isTTY: boolean };
  stderr: { isTTY: boolean };
  stripColor: (s: string) => string;
  removeColor: (s: string) => string;
  hasColor: (s: string) => boolean;
} = {
  level: 3,
  enabled: true,
  supportsColor: true,
  stdout: { isTTY: true },
  stderr: { isTTY: true },
  stripColor: (s: string) => s.replace(/\u001b\[[0-9;]*m/g, ''),
  removeColor: (s: string) => s.replace(/\u001b\[[0-9;]*m/g, ''),
  hasColor: (s: string) => s.length > 0,
} as any;

// Add all chalk methods
for (const [name, code] of Object.entries(styles)) {
  (chalk as any)[name] = createColor(name);
}

module.exports = chalk;
