# 🚀 Quick Start Guide - Interview Questions Skill

## 5分钟快速上手

### 第一步：验证安装

检查文件结构：
```bash
ls -la .claude/skills/
```

你应该看到：
- `interview-questions.yaml` - Skill配置
- `scripts/interview_questions.py` - 主脚本
- `scripts/interview_questions_enhanced.py` - 增强版脚本

### 第二步：运行第一个示例

```bash
python .claude/skills/scripts/interview_questions.py "agent development" --count 3
```

输出示例：
```markdown
# Interview Questions: agent development

Generated 3 questions

## Question 1
**Level:** Mid
**Category:** Architecture
### What are the key components of an AI agent architecture?
...
```

### 第三步：在Claude Code中使用

如果你在Claude Code中，直接输入：

```
/interview agent development
```

Claude会自动：
1. 执行skill
2. **搜索真实面试题**：从网上搜索实际的面试题
3. **提取问题**：从GeeksforGeeks、LeetCode等网站提取
4. **搜索答案**：使用WebSearch为每个问题搜索详细答案
5. 格式化输出，包含来源链接

## 常用命令

### 基础用法

```bash
# Agent开发相关
/interview "agent development" --count 5

# Python面试题
/interview "Python" --count 10

# LangChain框架
/interview "LangChain"

# RAG系统
/interview "RAG systems" --count 7
```

### 直接使用脚本

```bash
# 本地模板模式（离线可用）
python .claude/skills/scripts/interview_questions.py "topic" --count 5

# JSON格式
python .claude/skills/scripts/interview_questions.py "Python" --format json

# Web搜索模式 - 搜索真实面试题（需要API key）
export SERPER_API_KEY="your_api_key"  # 免费获取: https://serper.dev/

# 方法1: 使用--web参数
python .claude/skills/scripts/interview_questions.py "agent development" --web --count 5

# 方法2: 直接使用Web搜索脚本
python .claude/skills/scripts/interview_questions_web.py "Python" --count 10

# 通过命令行传递API密钥
python .claude/skills/scripts/interview_questions_web.py "LangChain" --api-key YOUR_KEY
```

## 运行测试

验证所有功能是否正常：

```bash
cd .claude/skills/scripts
bash test_skills.sh
```

## 自定义配置

### 添加新的面试题主题

编辑 `scripts/interview_questions.py`:

```python
# 在 get_common_questions() 函数中添加
elif "your_new_topic" in topic.lower():
    specific_questions = [
        {
            "question": "Your question here?",
            "level": "Mid",
            "category": "YourCategory"
        }
    ]
```

### 配置Web搜索（可选）

1. 获取API密钥（Serper.dev或其他）
2. 创建 `.env` 文件：
   ```bash
   cp .claude/skills/.env.example .claude/skills/.env
   ```
3. 填入你的API密钥
4. 使用增强版脚本

## 常见问题

### Q: Skill无法识别？
A: 确保文件路径正确，配置文件在 `.claude/skills/` 目录下

### Q: 如何获取更详细的答案？
A:
- 方式1: 在Claude Code中使用 `/interview` 命令（会自动使用WebSearch）
- 方式2: 使用增强版脚本并配置API密钥
- 方式3: 手动搜索脚本输出的问题

### Q: 支持哪些主题？
A:
- **内置支持**: Agent Development, Python, LangChain, RAG
- **通用模板**: 任何技术主题都可以使用基础问题模板
- **自定义**: 可以轻松添加新主题

### Q: 如何准备面试？
A:
1. 每天练习3-5道题
2. 实际编写代码验证答案
3. 对着镜子讲解概念
4. 准备真实项目案例
5. 复习并总结重点

## 学习路径

### 初学者（0-2年）
```bash
/interview "Python basics" --count 10
/interview "basic programming concepts" --count 8
/interview "data structures" --count 5
```

### 中级开发者（2-5年）
```bash
/interview "agent development" --count 8
/interview "LangChain architecture" --count 6
/interview "system design" --count 5
```

### 高级开发者（5年+）
```bash
/interview "production agent systems" --count 5
/interview "distributed systems" --count 5
/interview "performance optimization" --count 5
```

## 下一步

1. 📖 阅读完整文档: `README.md`
2. 📚 查看详细用法: `USAGE.md`
3. 🧪 运行测试: `scripts/test_skills.sh`
4. 🎯 开始练习: `/interview "your topic"`

## 获取帮助

- 查看文档: `.claude/skills/README.md`
- 运行帮助: `python interview_questions.py --help`
- GitHub Issues: [提交问题]

祝你面试成功！💪
