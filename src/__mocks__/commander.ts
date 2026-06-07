// Mock for ESM-only commander module
const mockCommand = jest.fn(() => ({
  argument: jest.fn().mockReturnThis(),
  option: jest.fn().mockReturnThis(),
  action: jest.fn().mockReturnThis(),
  description: jest.fn().mockReturnThis(),
  aliases: jest.fn().mockReturnThis(),
  addHelpText: jest.fn().mockReturnThis(),
  help: jest.fn().mockReturnThis(),
  version: jest.fn().mockReturnThis(),
  parse: jest.fn().mockReturnThis(),
  commands: [],
  options: [],
  args: [],
}));

const mockArgument = jest.fn(() => ({}));
const mockOption = jest.fn(() => ({}));

module.exports = {
  Command: mockCommand,
  Argument: mockArgument,
  Option: mockOption,
};
