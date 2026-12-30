## NIST Misra1a 吸附实验

[Misra1a](https://www.itl.nist.gov/div898/strd/nls/data/misra1a.shtml) 是 D. Misra 于 1978 年在 NIST 研究单分子层吸附时得到的 14 组压力与体积观测。取自 [StRD 原始数据和认证值](https://www.itl.nist.gov/div898/strd/nls/data/LINKS/DATA/Misra1a.dat)。示例把原文件的 y、x 两列按原顺序转换为 volume、pressure，保留全部观测，未补充原文件未注明的单位。

在原生编辑器或浏览器计算页打开 [实验文档](../examples/nist-misra1a.cmeasure)。文档内嵌了与[独立 CSV](../examples/nist-misra1a.csv) 相同的数据。横轴是压力，纵轴是吸附体积。压力升高时，模型预测体积逐渐接近上限 A。

```text
ds = dataset["Misra1a"]
p = col[ds, "pressure"]
v = col[ds, "volume"]
F[x] := A*(1-exp[-k*x])
r = fitnl[F, p, v, {250, 0.0005}, "params=A,k"]
r.A
r.k
r.chi2
```

拟合采用等权非线性最小二乘，压力作为给定的自变量。此处 r.chi2 即残差平方和，不代表已知噪声方差下的卡方检验。图中红色折线表示残差。试将初值改成 {500, 0.0001}，观察两次拟合是否收敛到相同结果。

| 检查项 | NIST 认证值 | 初值 250 和 0.0005 的实测结果 |
|---|---:|---:|
| 吸附上限 A | 238.94212918 | 238.94212919265 |
| 速率参数 k | 0.00055015643181 | 0.000550156431769 |
| 残差平方和 | 0.12455138894 | 0.12455138894441 |
| 自由度 | 12 | 12 |

在根目录运行以下命令。脚本检查两组初值、两种后端、14 个观测、零跳点和自由度，并从 CSV 独立重算残差平方和。参数与残差平方和相对认证值的误差须小于 1e-8，独立重算与内核报告的残差平方和绝对差须小于 1e-11。

```sh
moon build --target native
node scripts/build-kernel.mjs
node tests/acceptance/nist.mjs
```
