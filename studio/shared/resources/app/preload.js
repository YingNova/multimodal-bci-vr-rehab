// 康游智创 · 安全桥接：向APP页面暴露受控API（contextIsolation）
const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('kangyouDesktop', {
  rehab:(op,data)=>ipcRenderer.invoke('rehab',op,data),
  /* 窗口控制 */
  window: {
    minimize: () => ipcRenderer.send('win-minimize'),
    maximize: () => ipcRenderer.send('win-maximize'),
    close: () => ipcRenderer.send('win-close'),
    state: () => ipcRenderer.invoke('get-window-state'),
    onState: (cb) => ipcRenderer.on('window-state', (_e, v) => cb(v))
  },
  /* 拉起本地程序 */
  launchGame: (payload) => ipcRenderer.invoke('launch-game', payload),
  openGameFolder: () => ipcRenderer.invoke('open-game-folder'),
  /* 环境/配置 */
  getDesktopInfo: () => ipcRenderer.invoke('get-desktop-info'),
  saveConfig: (patch) => ipcRenderer.invoke('save-config', patch),
  pickExe: () => ipcRenderer.invoke('pick-exe'),
  /* AI Agent（主进程代理多模型API：GLM/DeepSeek/Kimi/OpenAI/Claude等） */
  agentChat: (payload) => ipcRenderer.invoke('agent-chat', payload)
});
