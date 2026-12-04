# ORION-XMAS · 深空暖琥珀圣诞生活舱

在深空飞船里拆盲盒、听黑胶、拉上丝绒窗帘休息，也可以启动曲速跃迁，在地月轨道、土星环和玫瑰星云之间巡航。

- 第一人称舱内漫游、五个观赏机位和穿窗航拍。手机和平板支持触控转向与虚拟摇杆。
- 四款盲盒手办、多声部留声机、全舱失重、工程线框与可开合的舷窗防护。
- 支持拍立得 PNG 下载、可分享的定制圣诞贺卡和纯净录屏模式。

## 本地运行

建议使用 Node.js 24。构建兼容 Node.js 20.19+（20 系列）或 22.12 及以上版本。体验需要支持 WebGL 2 的浏览器。

```sh
npm ci
npm run dev
```

开发地址为 `http://localhost:5173/`。预览生产包时运行以下命令，然后访问 `http://localhost:4173/`。

```sh
npm run build
npm run preview
```

## 快捷键

| 操作 | 按键或输入 |
| --- | --- |
| 前后左右移动 | `W` / `A` / `S` / `D` |
| 转动视角 | 方向键、鼠标拖拽或单指滑动。点击空处可锁定鼠标 |
| 飞出深空 / 返回舱内 | `F` |
| 舱外下降 / 上升 | `Q` / `E` |
| 全舱失重 | `G` |
| 工程线框 | `X` |
| 切换休眠防护闸与窗帘 | `B` 或点击床头面板 |
| 曲速跃迁 | `V` 或点击窗台领航台 |
| 舱内全景 / 圣诞树 / 书桌与留声机 / 床铺 / 舱外航拍 | `1` / `2` / `3` / `4` / `5` |
| 拍立得截图 | `P` |
| 隐藏 / 显示界面 | `H` |
| 重置彩蛋 | `R` |
| 音效开关 | `M` |
| 解除指针锁或关闭弹窗 | `Esc` |

## 免费部署

三个平台都使用 `dist`。构建生成相对资源路径，同一份产物可部署在根目录或 `/orion-xmas/` 这样的子路径下。

### Vercel

1. 将代码推送到 Git 仓库，在 Vercel 导入项目。个人非商业用途可选 Hobby 免费方案。
2. 选择仓库根目录和 **Vite** 框架预设，Node.js 版本选 **24.x**。项目的 `vercel.json` 会配置依赖安装、构建、`dist` 输出及带哈希资源的缓存。
3. 点击 **Deploy**，从部署详情打开分配的 `.vercel.app` 地址。

[Vercel 项目配置](https://vercel.com/docs/project-configuration/vercel-json) · [Hobby 方案](https://vercel.com/docs/plans/hobby)

### Cloudflare Pages

1. 在 **Workers & Pages** 创建 **Pages** 项目并连接 Git 仓库，生产分支选 `main`。
2. 设定构建命令 `npm run build`、输出目录 `dist`，在构建变量里设置 `NODE_VERSION=24`。
3. 保存并部署，从项目详情打开分配的 `.pages.dev` 地址。

[Cloudflare 构建配置](https://developers.cloudflare.com/pages/configuration/build-configuration/) · [构建环境版本](https://developers.cloudflare.com/pages/configuration/build-image/)

### GitHub Pages

1. 将代码推送到公开 GitHub 仓库，在 **Settings → Pages → Build and deployment → Source** 选择 **GitHub Actions**。
2. 推送到 `main`，或在 **Actions** 页面手动运行 **Deploy ORION-XMAS to GitHub Pages**。工作流使用 Node.js 20 安装依赖、构建并发布 `dist`。
3. 部署成功后，从工作流或 Pages 设置打开站点。项目站点的地址形如 `https://username.github.io/orion-xmas/`。

[GitHub Pages 发布源设置](https://docs.github.com/en/pages/getting-started-with-github-pages/configuring-a-publishing-source-for-your-github-pages-site)

## 分享专属贺卡

在站点地址后添加 `?to=名字&msg=祝福语`，例如 `https://username.github.io/orion-xmas/?to=小雪&msg=愿你在深空也能被温暖包围`。打开链接，在床边掀开被子即可看到贺卡。也可以点击贺卡，在编辑器中生成并复制自动编码的链接。
