# 🌐 Web搜索功能指南

## 概述

Interview Questions Skill现在支持从互联网搜索**真实的面试题**，而不仅仅是使用内置模板！

## 🆚 两种模式对比

### 本地模板模式（默认）
- ✅ **优点**: 离线可用，快速响应，无需API密钥
- ❌ **缺点**: 问题是预定义的，可能不够新
- 💡 **适用**: 快速练习、了解题型、离线学习

### Web搜索模式（新功能）
- ✅ **优点**: 真实面试题，来自实际面试网站，最新内容
- ❌ **缺点**: 需要API密钥，需要网络连接
- 💡 **适用**: 深度准备、获取最新题目、了解真实面试

## 🚀 如何使用Web搜索

### 方式1: 在Claude Code中使用（最简单）

直接使用skill命令，Claude会自动搜索网络：

```
/interview agent development
```

**工作流程**：
1. Claude收到指令
2. 自动使用WebSearch搜索真实面试题
3. 从多个网站提取问题（GeeksforGeeks、LeetCode、技术博客等）
4. 为每个问题搜索详细答案
5. 格式化输出，包含来源链接

**无需任何配置！** Claude的WebSearch功能已内置。

---

### 方式2: 命令行使用（需要API密钥）

#### Step 1: 获取免费API密钥

访问 [Serper.dev](https://serper.dev/) 注册并获取免费API密钥：
- 免费额度：2,500次搜索/月
- 无需信用卡

#### Step 2: 配置API密钥

```bash
# 方法1: 环境变量（推荐）
export SERPER_API_KEY="your_api_key_here"

# 方法2: 创建.env文件
cd .claude/skills
cp .env.example .env
# 编辑.env文件，填入你的API密钥
```

#### Step 3: 运行Web搜索

```bash
# 使用--web参数
python .claude/skills/scripts/interview_questions.py "agent development" --web --count 5

# 或者直接使用Web搜索脚本
python .claude/skills/scripts/interview_questions_web.py "Python" --count 10

# 通过命令行传递API密钥（不使用环境变量）
python .claude/skills/scripts/interview_questions_web.py "LangChain" --api-key YOUR_KEY --count 5
```

## 📊 输出对比

### 本地模板模式输出

```markdown
# Interview Questions: agent development

Generated 3 questions

## Question 1
**Level:** Mid
**Category:** Architecture

### What are the key components of an AI agent architecture?

**Answer:**
_[Template mode - search online for detailed answer]_

**Recommended approach:**
1. Search online for: What are the key components of an AI agent architecture?
2. Look for authoritative sources
```

### Web搜索模式输出

```markdown
# 🌐 Real Interview Questions: agent development

Found 5 real interview questions from the web

## Question 1/5
**Difficulty:** Mid | **Category:** Architecture
**Source:** [GeeksforGeeks](https://www.geeksforgeeks.org/...)

### ❓ What are the main components in an AI agent system and how do they interact?

**Context from source:**
> An AI agent typically consists of sensors for perception,
> actuators for action, and a reasoning engine...

**💡 How to answer:**
1. Start with a clear definition
2. Provide concrete examples
3. Discuss trade-offs and best practices

**🔍 Research tips:**
- Search: `What are the main components in an AI agent system`
- Visit source: https://www.geeksforgeeks.org/...
- Look for code examples

---

## 📚 Sources
1. [GeeksforGeeks](https://www.geeksforgeeks.org/...)
2. [Medium Tech Blog](https://medium.com/...)
3. [LeetCode Discuss](https://leetcode.com/discuss/...)
```

## 🎯 实际应用场景

### 场景1: 准备特定公司面试

```bash
# 搜索真实的Agent开发面试题
/interview "agent development Google interview"

# 搜索Python面试题（附带公司名）
/interview "Python developer Meta interview questions"
```

### 场景2: 了解最新技术趋势

```bash
# 搜索2026年最新的面试题
/interview "LangChain 2026 interview questions"

# 了解新兴技术
/interview "AI agent framework latest interview"
```

### 场景3: 对比多个来源

```bash
# 获取多个来源的问题
python interview_questions_web.py "system design" --count 10

# 导出JSON格式用于分析
python interview_questions_web.py "Python" --format json > questions.json
```

## 🔍 搜索来源

Web搜索会从以下类型的网站提取问题：

1. **技术问答网站**
   - GeeksforGeeks
   - Stack Overflow
   - LeetCode

2. **公司技术博客**
   - Medium
   - Dev.to
   - Company engineering blogs

3. **面试准备网站**
   - InterviewBit
   - Pramp
   - Glassdoor

4. **教育平台**
   - Coursera forums
   - Udemy Q&A
   - GitHub discussions

## ⚙️ 高级配置

### 自定义搜索查询

编辑 `interview_questions_web.py` 的搜索查询：

```python
# 在 main() 函数中
search_query = f"{args.topic} interview questions and answers 2026"

# 可以修改为：
search_query = f"{args.topic} senior developer interview questions"
# 或
search_query = f"{args.topic} real interview questions asked at FAANG"
```

### 增加搜索结果数量

```python
# 在 search_questions_serper() 调用中
results = search_questions_serper(search_query, api_key, args.count * 3)
# 修改倍数可以获取更多候选结果
```

## 🐛 故障排除

### 问题1: "No API key provided"

**原因**: 未设置API密钥

**解决**:
```bash
export SERPER_API_KEY="your_key"
# 或
python script.py --api-key YOUR_KEY
```

### 问题2: "No results found"

**可能原因**:
1. API密钥无效或过期
2. 网络连接问题
3. API配额用完

**解决**:
1. 检查API密钥是否正确
2. 访问 https://serper.dev/dashboard 查看配额
3. 尝试更换搜索关键词

### 问题3: "requests library not installed"

**解决**:
```bash
pip install requests
```

### 问题4: 提取的问题质量不高

**解决**:
1. 增加 `--count` 参数，获取更多选项
2. 修改搜索查询，添加"senior"、"advanced"等关键词
3. 使用更具体的主题，如"LangChain RAG implementation"而不是"LangChain"

## 💡 最佳实践

### 1. 组合使用两种模式

```bash
# 先用本地模板快速了解题型
python interview_questions.py "agent development" --count 3

# 再用Web搜索获取真实题目深入准备
python interview_questions.py "agent development" --web --count 10
```

### 2. 定期搜索新题目

```bash
# 每周搜索一次，了解最新趋势
/interview "AI agent development 2026 trends"
```

### 3. 保存搜索结果

```bash
# 导出为文件，方便复习
python interview_questions_web.py "Python" --count 20 > python_questions.md
```

### 4. 针对性搜索

```bash
# 针对特定职级
/interview "senior Python developer advanced questions"

# 针对特定技术栈
/interview "FastAPI pytest async interview"
```

## 📈 API使用和成本

### Serper.dev 免费计划
- **每月配额**: 2,500次搜索
- **成本**: 完全免费
- **限制**: 无信用卡要求

### 估算使用量
- 每次运行搜索1-2次API调用
- 如果请求5道题，大约使用2-3次API调用
- 平均每天可以运行40-50次

### 付费计划（如果需要）
- **Basic**: $50/月，10,000次搜索
- **Pro**: $100/月，30,000次搜索

## 🎓 学习建议

1. **第1周**: 使用本地模板熟悉题型
2. **第2周**: 开始使用Web搜索获取真实题目
3. **第3-4周**: 结合两种模式，深度准备
4. **面试前**: 最后用Web搜索获取最新题目

## 🔗 相关资源

- [Serper API文档](https://serper.dev/docs)
- [GeeksforGeeks面试题](https://www.geeksforgeeks.org/interview-questions/)
- [LeetCode讨论区](https://leetcode.com/discuss/)

---

**开始使用Web搜索，获取真实面试题！** 🚀

```bash
/interview "your topic" --count 10
```
