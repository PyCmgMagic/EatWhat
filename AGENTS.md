# EatWhat 项目约束

新增、修改或评审前端菜单、选择器、搜索浮层、评分卡、补价和轻量确认框时，先阅读并遵守工作区已有的 `docs/界面交互动效约束.md`。在仅包含公开源码的检出中，以 [AnchoredPopover](frontend/src/components/AnchoredPopover.tsx) 及其[交互测试](frontend/src/components/anchored-popover.test.tsx) 为参考，复用已有组件的入口展开、关闭回收、焦点管理和减少动态效果处理。
