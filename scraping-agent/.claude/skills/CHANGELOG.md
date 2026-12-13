# 更新日志 (Changelog)

## v2.0.0 - 🌐 Web搜索功能上线 (2026-06-12)

### 🎉 重大更新

**新增Web搜索功能** - 现在可以从互联网搜索真实的面试题！

#### ✨ 新特性

1. **真实面试题搜索**
   - 从GeeksforGeeks、LeetCode、技术博客等网站搜索实际面试题
   - 自动提取问题并分类
   - 包含问题来源链接

2. **双模式支持**
   - 本地模板模式：快速、离线、无需API（保留原功能）
   - Web搜索模式：真实、最新、需要API密钥（新功能）

3. **Claude Code集成增强**
   - 在Claude Code中使用 `/interview` 时自动搜索网络
   - 无需任何配置，Claude自动使用WebSearch功能
   - 从多个来源聚合真实面试题

4. **新脚本**
   - `interview_questions_web.py` - 专门的Web搜索脚本
   - 支持Serper API进行Google搜索
   - 智能提取问题和难度级别

5. **增强的主脚本**
   - 添加 `--web` 参数，可选择Web搜索模式
   - 添加 `--api-key` 参数，方便传递API密钥
   - 自动调用Web搜索脚本

#### 📚 新文档

- **WEB_SEARCH_GUIDE.md** - 完整的Web搜索功能指南
- 更新了 README.md、QUICKSTART.md 说明Web搜索功能
- 更新了测试脚本，增加Web搜索测试

#### 🔧 技术改进

- 使用Serper API进行Web搜索
- 智能问题提取算法
- 自动难度级别推断
- 问题分类和格式化

#### 📖 使用方法

**在Claude Code中**：
```
/interview agent development
```
Claude会自动搜索网络上的真实面试题

**命令行使用**：
```bash
# 获取API密钥（免费）: https://serper.dev/
export SERPER_API_KEY="your_key"

# Web搜索模式
python interview_questions.py "Python" --web --count 5

# 或直接使用Web搜索脚本
python interview_questions_web.py "agent development" --count 10
```

#### 🆚 对比

| 特性 | v1.0 (本地模板) | v2.0 (Web搜索) |
|------|----------------|---------------|
| 离线使用 | ✅ | ❌ |
| 需要API | ❌ | ✅ |
| 问题来源 | 内置模板 | 真实网站 |
| 最新内容 | ⚠️ 预定义 | ✅ 实时搜索 |
| 速度 | ⚡ 很快 | 🔄 中等 |
| 问题质量 | ⭐⭐⭐ | ⭐⭐⭐⭐⭐ |

---

## v1.0.0 - 🚀 初始版本 (2026-06-12)

### ✨ 核心功能

1. **Claude Code Skill**
   - `/interview` 命令触发
   - 参数化配置（topic, count）
   - Claude自动处理和格式化

2. **本地模板系统**
   - Agent Development（5个专业问题）
   - Python（3个专业问题）
   - LangChain/LLM（3个专业问题）
   - 通用模板（5个基础问题）

3. **多种输出格式**
   - Markdown格式（默认）
   - JSON格式（--format json）

4. **学习资源**
   - GitHub awesome lists链接
   - 搜索建议
   - 学习路径推荐

5. **完整文档**
   - README.md - 完整功能说明
   - USAGE.md - 详细使用指南
   - QUICKSTART.md - 快速开始
   - PROJECT_SUMMARY.md - 项目总结
   - DEMO.md - 使用演示

### 📁 项目结构

```
.claude/skills/
├── interview-questions.yaml
├── scripts/
│   ├── interview_questions.py
│   ├── interview_questions_enhanced.py
│   └── test_skills.sh
└── [documentation files]
```

### 🎯 支持的主题

- Agent Development
- Python
- LangChain
- RAG Systems
- 以及任何其他技术主题（使用通用模板）

---

## 未来计划

### v2.1.0 (计划中)

- [ ] 支持更多搜索API（Google CSE, Bing等）
- [ ] 添加答案质量评分
- [ ] 支持中英文双语
- [ ] 缓存搜索结果

### v2.2.0 (计划中)

- [ ] AI生成个性化答案
- [ ] 面试难度自动评估
- [ ] 学习进度追踪
- [ ] 知识图谱可视化

### v3.0.0 (长期)

- [ ] 交互式面试模拟
- [ ] 语音问答练习
- [ ] 社区分享平台
- [ ] 公司特定题库

---

## 贡献

欢迎贡献代码和建议！

- 提交Issue报告bug
- 提交PR添加新功能
- 分享你的使用经验

## 致谢

感谢所有使用和改进这个skill的开发者！

---

**最后更新**: 2026-06-12
**当前版本**: v2.0.0
