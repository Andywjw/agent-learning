# Interview Questions Skill - 使用指南

## 快速开始

### 方式1: 使用Claude Code Skill（推荐）

在Claude Code中直接使用skill命令：

```
/interview agent development
```

Claude会：
1. 生成针对性的面试题
2. 使用WebSearch搜索详细答案
3. 提供格式化的输出，包括代码示例

### 方式2: 直接运行脚本

获取问题模板和学习资源：

```bash
python .claude/skills/scripts/interview_questions.py "agent development" --count 5
```

## 详细示例

### 示例1: Agent开发面试准备

```
/interview agent development --count 5
```

这将搜索并返回：
- AI agent架构的核心组件
- 工具选择和编排策略
- ReAct框架对比
- 内存系统实现
- 安全性和可靠性挑战

每个问题都包含：
- ✅ 问题描述
- ✅ 难度级别（Junior/Mid/Senior）
- ✅ 详细答案（通过WebSearch获取）
- ✅ 代码示例
- ✅ 实际应用场景

### 示例2: Python面试题

```
/interview Python --count 3
```

返回内容：
- 数据结构（lists vs tuples）
- 装饰器的使用
- GIL的原理和影响

### 示例3: LangChain/RAG系统

```
/interview "RAG systems" --count 5
```

涵盖主题：
- RAG基本概念
- 向量数据库选择
- 检索策略优化
- 上下文窗口管理
- 性能优化

## 支持的主题领域

### AI/ML相关
- `agent development` - AI智能体开发
- `LangChain` - LangChain框架
- `RAG systems` - 检索增强生成
- `prompt engineering` - 提示工程
- `machine learning` - 机器学习
- `deep learning` - 深度学习

### 编程语言
- `Python` - Python编程
- `JavaScript` - JavaScript/TypeScript
- `Go` - Go语言
- `Rust` - Rust语言

### 框架和工具
- `FastAPI` - FastAPI框架
- `React` - React开发
- `Docker` - 容器化
- `Kubernetes` - K8s编排

### 系统设计
- `system design` - 系统设计
- `distributed systems` - 分布式系统
- `microservices` - 微服务架构
- `database design` - 数据库设计

## 高级用法

### 组合多个主题

```
/interview "LangChain RAG implementation" --count 8
```

### 针对特定职级

在提问时指定职级：
```
/interview "senior Python developer" --count 5
```

### 获取实战项目题目

```
/interview "agent development practical projects" --count 3
```

## 输出格式

### Markdown格式（默认）

```markdown
# Interview Questions: agent development

## Question 1
**Level:** Mid
**Category:** Architecture

### What are the key components of an AI agent architecture?

**Answer:**
An AI agent architecture typically consists of:

1. **Perception Module**: Processes input from the environment
2. **Decision Making**: Core reasoning engine (often LLM-based)
3. **Action Execution**: Tool calling and orchestration
4. **Memory System**: Short-term and long-term memory
5. **Feedback Loop**: Learning from outcomes

**Code Example:**
\`\`\`python
class Agent:
    def __init__(self):
        self.perception = PerceptionModule()
        self.memory = MemorySystem()
        self.reasoner = LLMReasoner()
        self.executor = ActionExecutor()
\`\`\`

**Difficulty:** Mid-Level
**Real-world Usage:** Production agent systems like AutoGPT, LangChain Agents
```

### JSON格式

```bash
python .claude/skills/scripts/interview_questions.py "Python" --format json
```

输出：
```json
{
  "topic": "Python",
  "count": 5,
  "questions": [
    {
      "question": "Explain the difference between lists and tuples in Python",
      "level": "Junior",
      "category": "Data Structures"
    }
  ],
  "github_resources": [...]
}
```

## 学习路径建议

### 1. Junior级别（0-2年）
重点学习基础概念和基本实现

```
/interview "Python basics" --count 10
/interview "basic agent concepts" --count 5
```

### 2. Mid级别（2-5年）
深入框架和架构设计

```
/interview "LangChain architecture" --count 8
/interview "agent system design" --count 5
```

### 3. Senior级别（5年+）
关注性能、可扩展性和最佳实践

```
/interview "production agent systems" --count 5
/interview "agent performance optimization" --count 5
```

## 最佳实践

1. **定期练习**: 每天练习2-3道题
2. **实际编码**: 尝试实现答案中的代码示例
3. **深度研究**: 点击提供的资源链接深入学习
4. **模拟面试**: 对着镜子或朋友讲解答案
5. **记录笔记**: 整理自己的答案模板

## 故障排除

### 问题: Skill无法识别
**解决方案**: 确保`.claude/skills`目录存在且配置文件格式正确

### 问题: WebSearch不可用
**解决方案**: WebSearch仅在美国地区可用。可以直接使用脚本获取问题模板：
```bash
python .claude/skills/scripts/interview_questions.py "topic"
```

### 问题: 想要更多特定主题的题目
**解决方案**: 编辑`interview_questions.py`，在`get_common_questions()`中添加新主题

## 资源链接

- [Awesome AI Agents](https://github.com/e2b-dev/awesome-ai-agents)
- [LangChain Documentation](https://python.langchain.com/)
- [Agent Development Best Practices](https://github.com/anthropics/anthropic-cookbook)

## 反馈和改进

如果你有任何建议或发现问题，请：
1. 提交Issue
2. 贡献代码
3. 分享你的面试经验

祝面试顺利！🚀
