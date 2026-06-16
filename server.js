const express = require('express');
const bodyParser = require('body-parser');
const cors = require('cors');
const path = require('path');
const fs = require('fs');

const { initDatabase } = require('./db/database');
const apiRoutes = require('./routes/api');
const { initSeedData } = require('./seed');

const app = express();
const PORT = process.env.PORT || 3000;

const dataDir = path.join(__dirname, 'data');
if (!fs.existsSync(dataDir)) {
  fs.mkdirSync(dataDir, { recursive: true });
}

app.use(cors());
app.use(bodyParser.json());
app.use(bodyParser.urlencoded({ extended: true }));

app.use(express.static(path.join(__dirname, 'public')));

app.use('/api', apiRoutes);

app.get('/', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

initDatabase();
initSeedData();

app.listen(PORT, () => {
  console.log('');
  console.log('============================================');
  console.log('  家教匹配平台企业微信应用已启动');
  console.log('============================================');
  console.log('');
  console.log(`  访问地址: http://localhost:${PORT}`);
  console.log('');
  console.log('  测试账号:');
  console.log('    学员端 - 输入姓名: 小明 / 小红 / 小刚 / 小丽');
  console.log('    老师端 - 输入姓名: 张老师 / 李老师 / 王老师');
  console.log('    管理员 - 输入姓名: 管理员 (先选任意角色登录)');
  console.log('');
  console.log('  功能模块:');
  console.log('    ✓ 双向撮合模块 - 双方同意才成交');
  console.log('    ✓ 契合排序模块 - 智能评分排序');
  console.log('    ✓ 时段排课模块 - 灵活排课');
  console.log('    ✓ 冲突校验模块 - 时间冲突检测');
  console.log('    ✓ 师资审核模块 - 资质审核管理');
  console.log('    ✓ 试听课程模块 - 试听课安排');
  console.log('');
});
