# Claude Code Skills - Interview Questions

这个目录包含自定义的Claude Code skills，用于帮助面试准备。

## 📋 可用的Skills

### /interview - 面试题搜索

根据指定主题搜索和获取面试题及答案。

#### 使用方法

```bash
/interview "agent development"
/interview "Python" --count 10
/interview "LangChain"
```

#### 参数

- `topic` (必需): 面试题的主题，例如：
  - "agent development"
  - "Python"
  - "LangChain"
  - "RAG systems"
  - "machine learning"

- `count` (可选): 要获取的题目数量，默认为5

#### 功能特性

1. **双模式支持**:
   - **本地模板模式**: 使用内置的专业面试题模板（离线可用）
   - **Web搜索模式**: 从互联网搜索真实的面试题（需要API密钥）
2. **智能主题识别**: 根据不同主题生成相应的面试题
3. **难度分级**: Junior / Mid / Senior
4. **分类整理**: 按照问题类型分类
5. **资源链接**: 提供GitHub和其他学习资源
6. **Claude集成**: 在Claude Code中使用时自动通过WebSearch搜索真实面试题和答案

#### 支持的主题

- **Agent Development**: AI agent架构、工具编排、内存管理等
- **Python**: 数据结构、高级特性、内部机制等
- **LangChain/LLM**: 链式调用、RAG实现、提示工程等
- **通用技术**: 适用于任何技术主题的基础问题

## 🛠️ 手动使用脚本

### 本地模板模式（离线可用）

```bash
# 基本使用 - 使用内置模板
python .claude/skills/scripts/interview_questions.py "agent development"

# 指定数量
python .claude/skills/scripts/interview_questions.py "Python" --count 10

# JSON格式输出
python .claude/skills/scripts/interview_questions.py "LangChain" --format json
```

### Web搜索模式（搜索真实面试题）

```bash
# 需要先设置API密钥（免费获取: https://serper.dev/）
export SERPER_API_KEY="your_api_key_here"

# 使用--web参数搜索真实面试题
python .claude/skills/scripts/interview_questions.py "agent development" --web --count 5

# 或者直接使用专门的Web搜索脚本
python .claude/skills/scripts/interview_questions_web.py "Python" --count 10

# 通过命令行传递API密钥
python .claude/skills/scripts/interview_questions_web.py "LangChain" --api-key YOUR_KEY --count 5
```

## 📚 工作原理

### 在Claude Code中使用（推荐）

1. **Skill触发**: 用户调用 `/interview "topic"`
2. **WebSearch搜索**: Claude自动使用WebSearch搜索真实面试题
   - 搜索查询："{topic} interview questions and answers 2026"
   - 从多个来源提取真实问题（GeeksforGeeks、LeetCode等）
3. **答案搜索**: 对每个问题再次搜索详细答案
4. **格式化输出**: 以Markdown格式展示，包含来源链接

### 命令行使用

**本地模板模式**:
1. **脚本执行**: 运行 `interview_questions.py`
2. **问题生成**: 根据主题使用内置模板生成问题
3. **资源推荐**: 提供GitHub链接和搜索建议

**Web搜索模式**:
1. **脚本执行**: 运行 `interview_questions.py --web` 或 `interview_questions_web.py`
2. **API调用**: 通过Serper API搜索真实面试题
3. **问题提取**: 从搜索结果中提取实际的面试问题
4. **格式化输出**: 包含问题来源和链接

## 🎯 使用示例

### 示例1: Agent开发面试题

```bash
/interview "agent development" --count 5
```

输出示例：
```markdown
# Interview Questions: agent development

## Question 1
**Level:** Mid
**Category:** Architecture

### What are the key components of an AI agent architecture?

**Answer:**
[详细答案，包括代码示例]
```

### 示例2: Python面试题

```bash
/interview "Python"
```

### 示例3: 获取更多题目

```bash
/interview "LangChain RAG" --count 10
```

## 🔧 自定义和扩展

### 添加新主题

编辑 `.claude/skills/scripts/interview_questions.py` 的 `get_common_questions()` 函数：

```python
elif "your_topic" in topic.lower():
    specific_questions = [
        {
            "question": "Your custom question",
            "level": "Mid",
            "category": "Category"
        }
    ]
```

### 修改问题模板

在 `base_questions` 列表中添加或修改问题模板。

## 📝 注意事项

1. 这个skill需要Claude Code的WebSearch功能来获取详细答案
2. WebSearch功能目前仅在美国地区可用
3. 如果WebSearch不可用，脚本会生成问题框架和学习资源链接

## 🤝 贡献

欢迎为这个skill添加更多主题和问题！

## 📄 许可

MIT License
