# 考研二战自律神器

小米手机可用的轻量 PWA，用于早计划、学习记录、晚复盘、防堕落提醒，以及 GitHub 私有仓库加密同步。

## 出门使用方式

把这个项目推到一个 GitHub 仓库，并在仓库设置中启用 GitHub Pages：

1. 打开仓库的 `Settings`。
2. 进入 `Pages`。
3. Source 选择 `GitHub Actions`。
4. 把代码推送到 `main` 分支。
5. 等 Actions 运行完成后，用手机打开 Pages 给出的 HTTPS 地址。

之后即使不在同一个 Wi-Fi，只带小米手机也可以打开这个 PWA。应用代码通过 GitHub Pages 加载；你的学习数据仍然会加密上传到你设置的 GitHub 私有仓库数据文件。

手机首次打开 HTTPS 地址后，可以在小米浏览器里添加到桌面。

## 本地开发预览

```bash
npm install
npm run dev -- --host 0.0.0.0
```

电脑和手机在同一 Wi-Fi 下时，可临时用手机浏览器打开 Vite 输出的 Network 地址，例如：

```text
http://192.168.x.x:5173/
```

这只是开发预览方式，不适合出门长期使用。

## GitHub 私库同步

在设置页填写：

- Owner：GitHub 用户名
- Repo：私有仓库名
- Branch：通常是 `main`
- Path：默认 `data/kaoyan-discipline.encrypted.json`
- Token：fine-grained token，只授予目标私库 Contents 读写权限
- 加密口令：只保存在当前手机输入框中，用于加密/解密数据

默认会自动填入 `snowreflection`、`kaoyan-discipline-data`、`main` 和 `data/kaoyan-discipline.encrypted.json`。如果打开“记住本机口令”，加密口令也会保存在当前浏览器的 localStorage，下次自动填写；不要在公共设备上开启。

未配置 GitHub 时，应用只保存到本机 IndexedDB。配置完整后，新增计划、学习记录、晚复盘会先本地保存，再尝试加密上传。

## 模块边界

- `src/domain`：学习任务、完成率、防堕落规则等纯业务逻辑
- `src/services/repository.ts`：IndexedDB 本地存储
- `src/services/cryptoBox.ts`：Web Crypto 加密解密
- `src/services/githubSync.ts`：GitHub Contents API 上传和恢复
- `src/App.tsx`：页面编排和用户交互
- `public/manifest.webmanifest`、`public/sw.js`：PWA 桌面启动与离线缓存

## 验证

```bash
npm run build
npm run lint
```
