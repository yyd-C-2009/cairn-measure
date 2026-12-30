name = "yyd-C-2009/cairn-measure-native-ui"

version = "0.1.0"

preferred_target = "native"

license = "Apache-2.0"

description = "Cairn Measure 原生桌面界面原型（Windows 优先，UI 原生化计划第 2–5 步）"

import {
  "yyd-C-2009/cairn-measure@0.1.0",
  "NoahLiu/native-gui@0.3.3",
  "NoahLiu/yoga-mbt@0.1.1",
}

options(
  "--moonbit-unstable-prebuild": "uia_patch/apply.mbtx",
)
