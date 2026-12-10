# FFmpeg 样片与交付校验

在安装了 FFmpeg、ffprobe、libx264 和 AAC 编码器的 Linux / macOS shell 运行 `sh make-sample.sh.txt`。输出目录必须尚未存在。脚本离线合成测试图和 440 Hz 音调，生成 18 秒 `original.mp4`，再导出 `sample.mp4` 与 `report.json`。无需账户、网络或客户素材。

实际在 Linux 的 FFmpeg 7.1.5 跑通。样片为 H.264 1280×720 与 AAC 音频，时长 15.000000 秒，4,476,932 字节。完整解码成功。不同编码器版本和输入会改变体积，测试音不能用来判断人声清晰度。

用自己的已授权原片替换时，先确认含有音轨，再将脚本里生成测试图的第一条 FFmpeg 命令替换为复制原片到输出目录。无声素材需将 `-map 0:a:0` 改为 `-map '0:a:0?'` 并把验收目标写成无音轨。竖屏请先与收件方约定画幅，当前命令固定输出 720 像素高。

交付前在目标播放器试听、检查方向与画面边缘，并约定平台体积上限。完整解码通过只说明文件可解码。公开发行或商用前另外核对原片权利与编码器条款。

[FFmpeg 命令文档](https://ffmpeg.org/ffmpeg.html) · [ffprobe 文档](https://ffmpeg.org/ffprobe.html)
