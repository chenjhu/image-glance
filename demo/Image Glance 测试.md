# Image Glance 测试

## 1. 普通图片保持原样

没有 `glance` 标记的图片应由 Obsidian 正常显示：

![[image-glance-demo.svg]]

## 2. Wiki 图片跟在文字后面

加入 `|glance` 后，图片才会变成不可点击的缩略图：这是一段连续文字 ![[image-glance-demo.svg|glance]] 然后文字继续。悬停时应出现较大的浮动预览，移开后自动关闭。

## 3. 单独一行的 Glance 图片

![[image-glance-demo.svg|glance]]

## 4. 标准 Markdown 图片

普通标准图片保持原样：

![Normal image](image-glance-demo.svg)

加入 `glance` 标记后缩小：文字开始 ![glance](image-glance-demo.svg) 文字结束。

也可以保留描述：文字开始 ![Demo preview|glance](image-glance-demo.svg) 文字结束。

## 5. 显式尺寸仍由 Obsidian 处理

![[image-glance-demo.svg|240]]
