/**
 * Obsidian Prism 全站扩展后台 Service Worker
 * 负责响应浏览器工具栏图标点击，通知当前活动标签页展开或收起控制中心抽屉
 */
'use strict';

chrome.action.onClicked.addListener((tab) => {
  if (!tab || typeof tab.id !== 'number') return;
  try {
    // 向当前标签页内容脚本发送切换控制面板消息；若目标为 edge:// 或 chrome:// 等受限内置页则静默忽略
    chrome.tabs.sendMessage(tab.id, { type: 'op-web-toggle-drawer' }, () => {
      void chrome.runtime.lastError;
    });
  } catch {
    // 忽略受限页面或已关闭标签页产生的通信异常
  }
});
