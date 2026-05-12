/**
 * Auto Scroll Content Script
 * 注入到页面中，负责实际的滚动逻辑
 */

(function () {
  // 防止重复注入
  if (window.__autoScrollInitialized) return;
  window.__autoScrollInitialized = true;

  let scrollState = {
    active: false,
    intervalId: null,
    animationId: null,
    speed: 2,          // 每次滚动的像素数（越大越快）
    interval: 50,      // 滚动触发间隔（ms），控制平滑度
    direction: 'down', // 'down' | 'up'
    mode: 'smooth',    // 'smooth' | 'step'
    stepInterval: 1000 // step 模式下每步间隔（ms）
  };

  /**
   * 获取页面真实的可滚动高度和当前滚动位置
   * 兼容不同网站的滚动容器（body vs documentElement）
   */
  function getScrollMetrics() {
    const el = document.documentElement;
    const body = document.body;
    // 取两者最大值，确保不遗漏任何布局方式
    const scrollHeight = Math.max(
      el.scrollHeight, el.offsetHeight, el.clientHeight,
      body.scrollHeight, body.offsetHeight, body.clientHeight
    );
    const scrollTop = window.scrollY || el.scrollTop || body.scrollTop;
    const clientHeight = window.innerHeight || el.clientHeight;
    return { scrollHeight, scrollTop, clientHeight };
  }

  /**
   * 检查是否真正到达边界：等待一段时间后确认 scrollHeight 没有增长
   * 用于处理懒加载/无限滚动页面
   * @param {'bottom'|'top'} edge
   * @param {Function} onConfirmed - 确认到达边界后的回调
   */
  function confirmEdge(edge, onConfirmed) {
    const { scrollHeight: heightBefore } = getScrollMetrics();
    // 等待 800ms，给懒加载留出触发和渲染时间
    setTimeout(() => {
      const { scrollHeight: heightAfter, scrollTop, clientHeight } = getScrollMetrics();
      if (heightAfter > heightBefore) {
        // 页面变高了，说明懒加载触发了新内容，继续滚动
        if (scrollState.active) {
          if (scrollState.mode === 'smooth') {
            smoothScroll();
          }
          // step 模式由 setInterval 自动继续，无需处理
        }
      } else {
        // scrollHeight 没变，真正到底了
        onConfirmed();
      }
    }, 800);
  }

  /**
   * 平滑滚动：使用 setTimeout 循环模拟鼠标持续滑动
   */
  function smoothScroll() {
    if (!scrollState.active) return;

    const delta = scrollState.direction === 'down' ? scrollState.speed : -scrollState.speed;
    window.scrollBy({ top: delta, behavior: 'instant' });

    const { scrollHeight, scrollTop, clientHeight } = getScrollMetrics();
    const atBottom = scrollTop + clientHeight >= scrollHeight - 2;
    const atTop = scrollTop <= 0;

    if (scrollState.direction === 'down' && atBottom) {
      // 先等待，确认不是懒加载触发的假底部
      confirmEdge('bottom', () => {
        stopScroll();
        chrome.runtime.sendMessage({ type: 'SCROLL_ENDED' });
      });
      return;
    }

    if (scrollState.direction === 'up' && atTop) {
      stopScroll();
      chrome.runtime.sendMessage({ type: 'SCROLL_ENDED' });
      return;
    }

    scrollState.animationId = setTimeout(smoothScroll, scrollState.interval);
  }

  /**
   * 分步滚动：每隔一段时间滚动一屏
   */
  function stepScroll() {
    if (!scrollState.active) return;

    const { scrollHeight, scrollTop, clientHeight } = getScrollMetrics();
    const scrollAmount = clientHeight * 0.85;
    const delta = scrollState.direction === 'down' ? scrollAmount : -scrollAmount;

    window.scrollBy({ top: delta, behavior: 'smooth' });

    const atBottom = scrollTop + clientHeight >= scrollHeight - 2;
    const atTop = scrollTop <= 0;

    if (scrollState.direction === 'down' && atBottom) {
      confirmEdge('bottom', () => {
        stopScroll();
        chrome.runtime.sendMessage({ type: 'SCROLL_ENDED' });
      });
    } else if (scrollState.direction === 'up' && atTop) {
      stopScroll();
      chrome.runtime.sendMessage({ type: 'SCROLL_ENDED' });
    }
  }

  function startScroll(config) {
    if (scrollState.active) stopScroll();

    Object.assign(scrollState, config, { active: true });

    if (scrollState.mode === 'smooth') {
      smoothScroll();
    } else {
      // step 模式：立即滚动一次，然后按间隔重复
      stepScroll();
      scrollState.intervalId = setInterval(stepScroll, scrollState.stepInterval);
    }
  }

  function stopScroll() {
    scrollState.active = false;
    if (scrollState.animationId) {
      clearTimeout(scrollState.animationId);
      scrollState.animationId = null;
    }
    if (scrollState.intervalId) {
      clearInterval(scrollState.intervalId);
      scrollState.intervalId = null;
    }
  }

  function getScrollInfo() {
    const { scrollHeight, scrollTop, clientHeight } = getScrollMetrics();
    const scrollable = scrollHeight - clientHeight;
    return {
      active: scrollState.active,
      scrollY: scrollTop,
      scrollHeight,
      innerHeight: clientHeight,
      progress: scrollable > 0 ? Math.round((scrollTop / scrollable) * 100) : 0
    };
  }

  // 监听来自 popup 的消息
  chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
    switch (message.type) {
      case 'START_SCROLL':
        startScroll(message.config);
        sendResponse({ success: true });
        break;

      case 'STOP_SCROLL':
        stopScroll();
        sendResponse({ success: true });
        break;

      case 'GET_STATUS':
        sendResponse(getScrollInfo());
        break;

      case 'UPDATE_CONFIG':
        Object.assign(scrollState, message.config);
        sendResponse({ success: true });
        break;

      default:
        break;
    }
    return true; // 保持消息通道开放
  });

  // 页面卸载时清理
  window.addEventListener('beforeunload', stopScroll);
})();
