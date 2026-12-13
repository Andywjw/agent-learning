# 🎬 Interview Questions Skill - 演示文档

## 快速演示

### 使用Claude Code Skill（推荐）

最简单的方式 - 在Claude Code中直接输入：

```
/interview agent development
```

### 使用命令行脚本

```bash
python .claude/skills/scripts/interview_questions.py "agent development" --count 5
```

## 🎯 实际使用场景演示

### 场景1: Agent开发面试准备

```bash
# 生成Agent开发面试题
/interview "agent development" --count 5
```

**预期输出**：包含以下主题的问题
- AI agent架构组件
- 工具选择和编排
- ReAct vs 其他框架
- 内存系统实现
- 安全性和可靠性

### 场景2: Python技术面试

```bash
# Python面试题
/interview "Python" --count 3
```

**预期输出**：
- Lists vs Tuples（Junior）
- 装饰器使用（Mid）
- GIL原理（Senior）

### 场景3: LangChain学习

```bash
# LangChain框架学习
/interview "LangChain" --count 5
```

## 📊 功能展示

### 1. 智能分级

每个问题都标注难度级别：
- **Junior**: 0-2年经验
- **Mid**: 2-5年经验
- **Senior**: 5年以上经验

### 2. 分类组织

问题按类别分组：
- **Fundamentals**: 基础概念
- **Architecture**: 架构设计
- **Implementation**: 具体实现
- **Advanced**: 高级话题

### 3. 学习资源

每次运行都会提供：
- GitHub awesome lists
- 搜索建议
- 官方文档链接

## 🚀 快速开始

1. 测试安装
```bash
python .claude/skills/scripts/interview_questions.py "test" --count 1
```

2. 运行完整测试
```bash
cd .claude/skills/scripts
bash test_skills.sh
```

3. 开始使用
```bash
/interview "your topic" --count 5
```

## 💡 最佳实践

1. **每日练习**: 3-5道题
2. **实际编码**: 验证答案
3. **深度学习**: 点击资源链接
4. **模拟面试**: 讲解给他人听

祝面试成功！🎯
