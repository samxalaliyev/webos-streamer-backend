const colors = {
  reset: "\x1b[0m",
  red: "\x1b[31m",
  green: "\x1b[32m",
  yellow: "\x1b[33m",
  blue: "\x1b[34m",
  gray: "\x1b[90m",
};

class Logger {
  timestamp() {
    return new Date().toISOString();
  }

  info(message, ...args) {
    console.log(
      `${colors.gray}[${this.timestamp()}]${colors.reset} ${colors.blue}INFO${
        colors.reset
      }`,
      message,
      ...args
    );
  }

  warn(message, ...args) {
    console.log(
      `${colors.gray}[${this.timestamp()}]${colors.reset} ${colors.yellow}WARN${
        colors.reset
      }`,
      message,
      ...args
    );
  }

  error(message, ...args) {
    console.error(
      `${colors.gray}[${this.timestamp()}]${colors.reset} ${colors.red}ERROR${
        colors.reset
      }`,
      message,
      ...args
    );
  }

  success(message, ...args) {
    console.log(
      `${colors.gray}[${this.timestamp()}]${colors.reset} ${
        colors.green
      }SUCCESS${colors.reset}`,
      message,
      ...args
    );
  }
}

module.exports = new Logger();
