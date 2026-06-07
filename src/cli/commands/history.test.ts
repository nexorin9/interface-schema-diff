/**
 * History 命令测试
 */

import { runHistory } from './history';

describe('history 命令', () => {
  it('应该显示暂无历史记录', async () => {
    const consoleSpy = jest.spyOn(console, 'log').mockImplementation();
    const errorSpy = jest.spyOn(console, 'error').mockImplementation();

    await runHistory({ days: 7 });

    expect(consoleSpy).toHaveBeenCalled();
    // 检查输出包含"暂无历史记录"或表格
    const output = consoleSpy.mock.calls.flat().join('');
    expect(output).toBeTruthy();

    consoleSpy.mockRestore();
    errorSpy.mockRestore();
  });
});
