# Agent 记忆模块完整架构设计

## 目录
- [1. Claude Code 的记忆机制](#1-claude-code-的记忆机制)
- [2. 完整记忆系统架构](#2-完整记忆系统架构)
- [3. 核心模块详解](#3-核心模块详解)
- [4. 实现方案](#4-实现方案)
- [5. 性能优化策略](#5-性能优化策略)

---

## 1. Claude Code 的记忆机制

### 1.1 我的记忆系统特点

作为 Claude Code，我的记忆系统包含以下几个层次：

#### **对话上下文窗口（短期记忆）**
- **容量**: 200,000 tokens
- **机制**: 完整保留当前对话的所有消息
- **特点**:
  - 包含用户输入、我的响应、工具调用结果
  - 按时间顺序组织
  - 当接近上限时自动总结压缩

#### **自动总结机制（中期记忆）**
- **触发条件**: 当上下文接近 token 限制时
- **内容**: 将早期对话压缩为摘要
- **保留**: 重要信息、决策、状态变化

#### **工具状态记忆**
- **TodoList**: 任务状态跟踪
- **文件系统**: 已读取/编辑的文件记录
- **Git 状态**: 代码库快照（对话开始时）

#### **没有的能力**
- ❌ 跨会话记忆（每次对话都是全新开始）
- ❌ 持久化长期知识库
- ❌ 主动检索历史对话

---

## 2. 完整记忆系统架构

### 2.1 系统架构图

```mermaid
graph TB
    subgraph "输入层 Input Layer"
        A[用户输入] --> B[多模态解析器]
        B --> C[文本]
        B --> D[图像]
        B --> E[代码]
        B --> F[文件]
    end

    subgraph "短期记忆层 Short-Term Memory"
        C & D & E & F --> G[对话缓冲区]
        G --> H[工作记忆 Working Memory]
        H --> I[注意力机制]
        I --> J[上下文窗口管理器]
    end

    subgraph "中期记忆层 Mid-Term Memory"
        J --> K[会话状态管理]
        K --> L[任务队列]
        K --> M[执行上下文]
        K --> N[变量状态]
    end

    subgraph "长期记忆层 Long-Term Memory"
        O[向量数据库] --> P[语义检索]
        Q[关系数据库] --> R[结构化存储]
        S[图数据库] --> T[知识图谱]
        U[时序数据库] --> V[事件流]
    end

    subgraph "记忆索引层 Memory Index"
        P & R & T & V --> W[统一检索接口]
        W --> X[相似度搜索]
        W --> Y[时间过滤]
        W --> Z[重要性排序]
    end

    subgraph "记忆管理层 Memory Management"
        AA[记忆编码器] --> AB[嵌入生成]
        AC[记忆巩固器] --> AD[定期压缩]
        AE[遗忘机制] --> AF[重要性衰减]
        AG[检索增强] --> AH[RAG Pipeline]
    end

    J --> AA
    AA --> O & Q & S & U
    W --> AH
    AH --> I

    subgraph "元记忆层 Meta-Memory"
        AI[记忆统计]
        AJ[检索性能监控]
        AK[记忆质量评估]
        AL[自适应策略]
    end

    W --> AI
    AI --> AL
    AL --> J

    subgraph "输出层 Output Layer"
        I --> AM[推理引擎]
        AM --> AN[响应生成器]
        AN --> AO[用户输出]
    end

    style G fill:#e1f5ff
    style O fill:#fff4e1
    style Q fill:#fff4e1
    style S fill:#fff4e1
    style U fill:#fff4e1
    style W fill:#f0e1ff
    style AM fill:#e1ffe1
```

### 2.2 数据流图

```mermaid
sequenceDiagram
    participant U as 用户
    participant STM as 短期记忆
    participant MTM as 中期记忆
    participant LTM as 长期记忆
    participant R as 推理引擎

    U->>STM: 输入查询
    STM->>STM: 添加到工作记忆
    STM->>MTM: 更新会话状态
    STM->>LTM: 触发相似度检索
    LTM-->>STM: 返回相关记忆
    STM->>R: 组合上下文
    R->>R: 推理生成
    R->>STM: 存储中间结果
    R->>U: 返回响应
    R->>LTM: 异步持久化重要信息
```

---

## 3. 核心模块详解

### 3.1 短期记忆模块 (Short-Term Memory)

#### **3.1.1 对话缓冲区 (Conversation Buffer)**

**功能**：
- 维护最近的 N 轮对话
- 保留完整的消息历史
- 支持快速访问和更新

**数据结构**：
```python
class ConversationBuffer:
    def __init__(self, max_tokens: int = 8000):
        self.messages: List[Message] = []
        self.max_tokens = max_tokens
        self.current_tokens = 0

    def add_message(self, message: Message):
        # 添加新消息，自动管理 token 限制
        pass

    def get_context(self) -> List[Message]:
        # 返回当前上下文
        pass

    def compress(self):
        # 压缩旧消息为摘要
        pass
```

**特点**：
- ✅ 零延迟访问
- ✅ 保留对话连贯性
- ✅ 自动溢出管理
- ⚠️ 容量有限（8K-32K tokens）

#### **3.1.2 工作记忆 (Working Memory)**

**功能**：
- 存储当前任务的临时状态
- 管理执行过程中的变量
- 跟踪子任务进度

**数据结构**：
```python
class WorkingMemory:
    def __init__(self):
        self.current_task: Task = None
        self.variables: Dict[str, Any] = {}
        self.execution_stack: List[Frame] = []
        self.tool_results: List[ToolResult] = []

    def push_context(self, task: Task):
        # 推入新任务上下文
        pass

    def pop_context(self) -> Task:
        # 弹出完成的任务
        pass

    def get_variable(self, key: str) -> Any:
        # 获取变量值
        pass
```

**应用场景**：
- 多步骤任务执行
- 工具调用链管理
- 中间结果暂存

#### **3.1.3 注意力机制 (Attention Mechanism)**

**功能**：
- 动态聚焦重要信息
- 过滤无关上下文
- 优化 token 使用

**实现方式**：
```python
class AttentionManager:
    def __init__(self):
        self.attention_weights: Dict[str, float] = {}

    def compute_relevance(self, query: str, memories: List[Memory]) -> List[float]:
        # 计算每个记忆的相关性分数
        embeddings = self.embed([query] + [m.content for m in memories])
        similarities = cosine_similarity(embeddings[0], embeddings[1:])
        return similarities

    def select_context(self, query: str, memories: List[Memory], max_tokens: int) -> List[Memory]:
        # 选择最相关的记忆填充上下文
        relevance_scores = self.compute_relevance(query, memories)
        selected = []
        tokens_used = 0

        for memory, score in sorted(zip(memories, relevance_scores),
                                    key=lambda x: x[1], reverse=True):
            if tokens_used + memory.token_count <= max_tokens:
                selected.append(memory)
                tokens_used += memory.token_count

        return selected
```

---

### 3.2 中期记忆模块 (Mid-Term Memory)

#### **3.2.1 会话状态管理 (Session State)**

**功能**：
- 维护整个会话的状态
- 跟踪用户偏好和上下文
- 管理多轮对话的连贯性

**数据结构**：
```python
class SessionState:
    def __init__(self, session_id: str):
        self.session_id = session_id
        self.start_time = datetime.now()
        self.user_profile: UserProfile = None
        self.conversation_history: List[Message] = []
        self.entities: Dict[str, Entity] = {}
        self.topics: List[str] = []
        self.pending_tasks: List[Task] = []

    def update_entity(self, entity: Entity):
        # 更新实体信息（如变量、对象、文件）
        self.entities[entity.name] = entity

    def track_topic(self, topic: str):
        # 跟踪对话主题变化
        if topic not in self.topics:
            self.topics.append(topic)
```

**特点**：
- 会话级持久化（单次对话内）
- 实体跟踪和引用解析
- 主题一致性维护

#### **3.2.2 任务队列 (Task Queue)**

**功能**：
- 管理待完成的任务
- 优先级调度
- 依赖关系处理

**实现**：
```python
class TaskQueue:
    def __init__(self):
        self.pending: List[Task] = []
        self.in_progress: List[Task] = []
        self.completed: List[Task] = []
        self.failed: List[Task] = []

    def add_task(self, task: Task):
        # 添加新任务
        self.pending.append(task)
        self._resort()

    def get_next_task(self) -> Optional[Task]:
        # 获取下一个可执行的任务
        for task in self.pending:
            if self._dependencies_satisfied(task):
                self.pending.remove(task)
                self.in_progress.append(task)
                return task
        return None

    def _dependencies_satisfied(self, task: Task) -> bool:
        # 检查依赖是否满足
        return all(dep in self.completed for dep in task.dependencies)
```

---

### 3.3 长期记忆模块 (Long-Term Memory)

#### **3.3.1 向量数据库 (Vector Database)**

**用途**：语义搜索和相似度匹配

**技术栈**：
- **数据库**: Pinecone / Weaviate / Qdrant / Milvus
- **嵌入模型**: OpenAI Ada-002 / Sentence-BERT / BGE

**Schema 设计**：
```python
class VectorMemory:
    """向量记忆存储"""

    id: str                          # 唯一标识
    embedding: List[float]           # 向量表示 (768/1536维)
    content: str                     # 原始内容
    content_type: str                # text/code/image/audio
    metadata: Dict[str, Any]         # 元数据
    timestamp: datetime              # 创建时间
    importance: float                # 重要性分数 (0-1)
    access_count: int                # 访问次数
    last_accessed: datetime          # 最后访问时间
```

**索引策略**：
```python
class VectorIndex:
    def __init__(self, dimension: int = 1536):
        self.client = PineconeClient()
        self.index = self.client.Index("agent-memory")

    def store(self, memory: Memory):
        """存储新记忆"""
        embedding = self.embed(memory.content)
        self.index.upsert([
            (memory.id, embedding, memory.metadata)
        ])

    def retrieve(self, query: str, top_k: int = 5,
                 filters: Dict = None) -> List[Memory]:
        """检索相似记忆"""
        query_embedding = self.embed(query)
        results = self.index.query(
            vector=query_embedding,
            top_k=top_k,
            filter=filters,
            include_metadata=True
        )
        return [self._to_memory(r) for r in results.matches]
```

**优化技巧**：
- **混合搜索**: 结合向量相似度和关键词匹配
- **分层索引**: 按时间/重要性分片
- **量化压缩**: 使用 PQ/HNSW 减少存储

#### **3.3.2 关系数据库 (Relational Database)**

**用途**：结构化数据和关系存储

**Schema 设计**：

```sql
-- 记忆表
CREATE TABLE memories (
    id VARCHAR(36) PRIMARY KEY,
    content TEXT NOT NULL,
    content_type VARCHAR(50),
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    importance FLOAT DEFAULT 0.5,
    access_count INT DEFAULT 0,
    last_accessed TIMESTAMP,
    session_id VARCHAR(36),
    user_id VARCHAR(36),
    INDEX idx_session (session_id),
    INDEX idx_importance (importance),
    INDEX idx_created (created_at)
);

-- 实体表
CREATE TABLE entities (
    id VARCHAR(36) PRIMARY KEY,
    name VARCHAR(255) NOT NULL,
    entity_type VARCHAR(50),
    properties JSON,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    INDEX idx_name (name),
    INDEX idx_type (entity_type)
);

-- 关系表
CREATE TABLE relationships (
    id VARCHAR(36) PRIMARY KEY,
    source_id VARCHAR(36),
    target_id VARCHAR(36),
    relation_type VARCHAR(50),
    strength FLOAT DEFAULT 1.0,
    metadata JSON,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (source_id) REFERENCES entities(id),
    FOREIGN KEY (target_id) REFERENCES entities(id),
    INDEX idx_source (source_id),
    INDEX idx_target (target_id)
);

-- 标签表
CREATE TABLE tags (
    id VARCHAR(36) PRIMARY KEY,
    name VARCHAR(100) UNIQUE NOT NULL,
    category VARCHAR(50)
);

-- 记忆-标签关联表
CREATE TABLE memory_tags (
    memory_id VARCHAR(36),
    tag_id VARCHAR(36),
    PRIMARY KEY (memory_id, tag_id),
    FOREIGN KEY (memory_id) REFERENCES memories(id),
    FOREIGN KEY (tag_id) REFERENCES tags(id)
);
```

**查询接口**：
```python
class RelationalMemoryStore:
    def __init__(self, db_url: str):
        self.engine = create_engine(db_url)

    def store_memory(self, memory: Memory):
        """存储记忆"""
        with self.engine.connect() as conn:
            conn.execute(
                text("""
                    INSERT INTO memories
                    (id, content, content_type, importance, session_id, user_id)
                    VALUES (:id, :content, :type, :importance, :session, :user)
                """),
                {
                    "id": memory.id,
                    "content": memory.content,
                    "type": memory.content_type,
                    "importance": memory.importance,
                    "session": memory.session_id,
                    "user": memory.user_id
                }
            )

    def get_by_session(self, session_id: str) -> List[Memory]:
        """获取会话的所有记忆"""
        with self.engine.connect() as conn:
            result = conn.execute(
                text("SELECT * FROM memories WHERE session_id = :session ORDER BY created_at"),
                {"session": session_id}
            )
            return [self._to_memory(row) for row in result]

    def update_access(self, memory_id: str):
        """更新访问统计"""
        with self.engine.connect() as conn:
            conn.execute(
                text("""
                    UPDATE memories
                    SET access_count = access_count + 1,
                        last_accessed = CURRENT_TIMESTAMP
                    WHERE id = :id
                """),
                {"id": memory_id}
            )
```

#### **3.3.3 知识图谱 (Knowledge Graph)**

**用途**：存储实体和关系，支持推理

**技术栈**：
- **图数据库**: Neo4j / Amazon Neptune / JanusGraph
- **查询语言**: Cypher / Gremlin

**图模型设计**：

```cypher
// 节点类型
(:Entity {
    id: String,
    name: String,
    type: String,
    properties: Map
})

(:Concept {
    id: String,
    name: String,
    definition: String,
    category: String
})

(:Event {
    id: String,
    description: String,
    timestamp: DateTime,
    location: String
})

(:Memory {
    id: String,
    content: String,
    created_at: DateTime,
    importance: Float
})

// 关系类型
(:Entity)-[:RELATED_TO {type: String, strength: Float}]->(:Entity)
(:Entity)-[:IS_A]->(:Concept)
(:Entity)-[:HAS_PROPERTY {key: String, value: String}]->(:Entity)
(:Event)-[:INVOLVES]->(:Entity)
(:Memory)-[:REFERENCES]->(:Entity)
(:Memory)-[:PART_OF]->(:Memory)  // 记忆分层
(:Concept)-[:SUBCONCEPT_OF]->(:Concept)
```

**查询接口**：
```python
class KnowledgeGraphStore:
    def __init__(self, uri: str, user: str, password: str):
        self.driver = GraphDatabase.driver(uri, auth=(user, password))

    def add_entity(self, entity: Entity):
        """添加实体"""
        with self.driver.session() as session:
            session.run("""
                CREATE (e:Entity {
                    id: $id,
                    name: $name,
                    type: $type,
                    properties: $properties
                })
            """, id=entity.id, name=entity.name,
                type=entity.type, properties=entity.properties)

    def add_relationship(self, source_id: str, target_id: str,
                        rel_type: str, properties: Dict = None):
        """添加关系"""
        with self.driver.session() as session:
            session.run("""
                MATCH (a:Entity {id: $source}), (b:Entity {id: $target})
                CREATE (a)-[r:RELATED_TO {
                    type: $rel_type,
                    properties: $properties
                }]->(b)
            """, source=source_id, target=target_id,
                rel_type=rel_type, properties=properties or {})

    def find_path(self, start_id: str, end_id: str, max_depth: int = 3):
        """查找实体间的路径"""
        with self.driver.session() as session:
            result = session.run("""
                MATCH path = shortestPath(
                    (start:Entity {id: $start})-[*..${max_depth}]-(end:Entity {id: $end})
                )
                RETURN path
            """, start=start_id, end=end_id, max_depth=max_depth)
            return result.single()

    def get_neighbors(self, entity_id: str, depth: int = 1):
        """获取实体的邻居"""
        with self.driver.session() as session:
            result = session.run("""
                MATCH (e:Entity {id: $id})-[r*1..${depth}]-(neighbor)
                RETURN neighbor, r
            """, id=entity_id, depth=depth)
            return [record for record in result]
```

**应用场景**：
- 多跳推理：通过关系链推断隐含信息
- 实体消歧：区分同名不同实体
- 知识补全：推断缺失的关系

#### **3.3.4 时序数据库 (Time-Series Database)**

**用途**：存储事件流和时间序列数据

**技术栈**：
- **数据库**: InfluxDB / TimescaleDB / Prometheus

**Schema 设计**：
```python
class TimeSeriesMemory:
    """时序记忆"""

    timestamp: datetime              # 时间戳
    event_type: str                  # 事件类型
    entity_id: str                   # 关联实体
    metric_name: str                 # 指标名称
    metric_value: float              # 指标值
    tags: Dict[str, str]            # 标签
    fields: Dict[str, Any]          # 字段
```

**存储接口**：
```python
class TimeSeriesStore:
    def __init__(self, url: str, token: str, org: str, bucket: str):
        self.client = InfluxDBClient(url=url, token=token, org=org)
        self.write_api = self.client.write_api()
        self.query_api = self.client.query_api()
        self.bucket = bucket

    def write_event(self, event: Event):
        """写入事件"""
        point = Point("agent_event") \
            .tag("type", event.event_type) \
            .tag("entity", event.entity_id) \
            .field("value", event.value) \
            .time(event.timestamp)

        self.write_api.write(bucket=self.bucket, record=point)

    def query_range(self, start: datetime, end: datetime,
                   event_type: str = None) -> List[Event]:
        """查询时间范围内的事件"""
        query = f'''
            from(bucket: "{self.bucket}")
                |> range(start: {start.isoformat()}, stop: {end.isoformat()})
        '''
        if event_type:
            query += f'|> filter(fn: (r) => r["type"] == "{event_type}")'

        result = self.query_api.query(query)
        return [self._to_event(record) for record in result]

    def aggregate(self, metric: str, window: str = "1h") -> List[Dict]:
        """聚合统计"""
        query = f'''
            from(bucket: "{self.bucket}")
                |> range(start: -24h)
                |> filter(fn: (r) => r["_measurement"] == "agent_event")
                |> filter(fn: (r) => r["_field"] == "{metric}")
                |> aggregateWindow(every: {window}, fn: mean)
        '''
        result = self.query_api.query(query)
        return [{"time": r.get_time(), "value": r.get_value()} for r in result]
```

---

### 3.4 多模态记忆 (Multimodal Memory)

#### **3.4.1 文本记忆 (Text Memory)**

**特点**：
- 最常见的记忆类型
- 使用文本嵌入模型
- 支持语义搜索

**处理流程**：
```python
class TextMemoryProcessor:
    def __init__(self):
        self.embedder = SentenceTransformer('all-MiniLM-L6-v2')
        self.chunker = TextChunker(chunk_size=512, overlap=50)

    def process(self, text: str, metadata: Dict = None) -> List[Memory]:
        """处理文本记忆"""
        # 1. 分块
        chunks = self.chunker.split(text)

        # 2. 生成嵌入
        embeddings = self.embedder.encode(chunks)

        # 3. 创建记忆对象
        memories = []
        for chunk, embedding in zip(chunks, embeddings):
            memory = Memory(
                content=chunk,
                embedding=embedding.tolist(),
                content_type="text",
                metadata=metadata or {}
            )
            memories.append(memory)

        return memories
```

#### **3.4.2 图像记忆 (Image Memory)**

**特点**：
- 使用视觉嵌入模型（CLIP / BLIP）
- 支持图文联合检索
- 可提取视觉特征和文本描述

**处理流程**：
```python
class ImageMemoryProcessor:
    def __init__(self):
        self.model = CLIPModel.from_pretrained("openai/clip-vit-base-patch32")
        self.processor = CLIPProcessor.from_pretrained("openai/clip-vit-base-patch32")
        self.captioner = BlipForConditionalGeneration.from_pretrained("Salesforce/blip-image-captioning-base")

    def process(self, image: Image, metadata: Dict = None) -> Memory:
        """处理图像记忆"""
        # 1. 生成图像嵌入
        inputs = self.processor(images=image, return_tensors="pt")
        image_embedding = self.model.get_image_features(**inputs)

        # 2. 生成文本描述
        caption = self.captioner.generate(**inputs)
        caption_text = self.processor.decode(caption[0], skip_special_tokens=True)

        # 3. 提取视觉特征
        visual_features = self.extract_features(image)

        # 4. 创建记忆
        memory = Memory(
            content=caption_text,
            embedding=image_embedding.detach().numpy().tolist()[0],
            content_type="image",
            metadata={
                **(metadata or {}),
                "visual_features": visual_features,
                "image_size": image.size,
                "format": image.format
            }
        )

        return memory
```

#### **3.4.3 代码记忆 (Code Memory)**

**特点**：
- 理解代码语义和结构
- 支持跨语言搜索
- 提取函数、类、变量等元素

**处理流程**：
```python
class CodeMemoryProcessor:
    def __init__(self):
        self.embedder = CodeBERTModel.from_pretrained("microsoft/codebert-base")
        self.parser = TreeSitter()

    def process(self, code: str, language: str, metadata: Dict = None) -> List[Memory]:
        """处理代码记忆"""
        # 1. 解析代码结构
        tree = self.parser.parse(code, language)

        # 2. 提取代码单元（函数、类等）
        units = self.extract_code_units(tree)

        # 3. 为每个单元生成嵌入
        memories = []
        for unit in units:
            embedding = self.embedder.encode(unit.code)

            memory = Memory(
                content=unit.code,
                embedding=embedding.tolist(),
                content_type="code",
                metadata={
                    **(metadata or {}),
                    "language": language,
                    "unit_type": unit.type,  # function/class/method
                    "name": unit.name,
                    "line_start": unit.line_start,
                    "line_end": unit.line_end,
                    "dependencies": unit.dependencies
                }
            )
            memories.append(memory)

        return memories
```

#### **3.4.4 音频记忆 (Audio Memory)**

**特点**：
- 语音转文本 + 音频特征
- 支持说话人识别
- 情感和语调分析

**处理流程**：
```python
class AudioMemoryProcessor:
    def __init__(self):
        self.transcriber = WhisperModel.from_pretrained("openai/whisper-base")
        self.embedder = Wav2Vec2Model.from_pretrained("facebook/wav2vec2-base")

    def process(self, audio_path: str, metadata: Dict = None) -> Memory:
        """处理音频记忆"""
        # 1. 加载音频
        audio, sr = librosa.load(audio_path)

        # 2. 语音转文本
        transcription = self.transcriber.transcribe(audio)

        # 3. 提取音频特征
        audio_features = self.embedder.extract_features(audio)

        # 4. 说话人特征
        speaker_embedding = self.extract_speaker_embedding(audio)

        # 5. 情感分析
        emotion = self.analyze_emotion(audio)

        memory = Memory(
            content=transcription["text"],
            embedding=audio_features.mean(dim=1).detach().numpy().tolist()[0],
            content_type="audio",
            metadata={
                **(metadata or {}),
                "duration": len(audio) / sr,
                "language": transcription["language"],
                "speaker_id": self.identify_speaker(speaker_embedding),
                "emotion": emotion,
                "audio_path": audio_path
            }
        )

        return memory
```

#### **3.4.5 跨模态融合 (Cross-Modal Fusion)**

**目标**：统一不同模态的记忆表示

**方法**：
```python
class MultimodalMemoryFusion:
    def __init__(self):
        self.text_encoder = CLIPTextEncoder()
        self.image_encoder = CLIPImageEncoder()
        self.code_encoder = CodeBERTEncoder()
        self.audio_encoder = Wav2Vec2Encoder()
        self.fusion_layer = nn.Linear(512 * 4, 512)  # 融合层

    def fuse(self, memories: List[Memory]) -> torch.Tensor:
        """融合多模态记忆"""
        embeddings = []

        for memory in memories:
            if memory.content_type == "text":
                emb = self.text_encoder(memory.content)
            elif memory.content_type == "image":
                emb = self.image_encoder(memory.raw_data)
            elif memory.content_type == "code":
                emb = self.code_encoder(memory.content)
            elif memory.content_type == "audio":
                emb = self.audio_encoder(memory.raw_data)
            else:
                emb = torch.zeros(512)

            embeddings.append(emb)

        # 拼接并融合
        combined = torch.cat(embeddings, dim=-1)
        fused = self.fusion_layer(combined)

        return fused
```

---

### 3.5 记忆检索模块 (Memory Retrieval)

#### **3.5.1 混合检索策略**

**组合多种检索方式**：

```python
class HybridRetriever:
    def __init__(self):
        self.vector_retriever = VectorRetriever()
        self.keyword_retriever = KeywordRetriever()
        self.graph_retriever = GraphRetriever()

    def retrieve(self, query: str, top_k: int = 10,
                 strategy: str = "hybrid") -> List[Memory]:
        """混合检索"""

        if strategy == "vector":
            return self.vector_retriever.search(query, top_k)

        elif strategy == "keyword":
            return self.keyword_retriever.search(query, top_k)

        elif strategy == "graph":
            return self.graph_retriever.search(query, top_k)

        elif strategy == "hybrid":
            # 1. 向量检索
            vector_results = self.vector_retriever.search(query, top_k * 2)

            # 2. 关键词检索
            keyword_results = self.keyword_retriever.search(query, top_k * 2)

            # 3. 图检索（关系扩展）
            entities = self.extract_entities(query)
            graph_results = []
            for entity in entities:
                graph_results.extend(
                    self.graph_retriever.get_neighbors(entity, depth=2)
                )

            # 4. 融合排序
            all_results = vector_results + keyword_results + graph_results
            reranked = self.rerank(query, all_results)

            return reranked[:top_k]
```

#### **3.5.2 重排序 (Reranking)**

**使用交叉编码器提升精度**：

```python
class Reranker:
    def __init__(self):
        self.model = CrossEncoder('cross-encoder/ms-marco-MiniLM-L-6-v2')

    def rerank(self, query: str, candidates: List[Memory],
               top_k: int = 10) -> List[Memory]:
        """重排序候选记忆"""

        # 1. 构建查询-文档对
        pairs = [(query, candidate.content) for candidate in candidates]

        # 2. 计算相关性分数
        scores = self.model.predict(pairs)

        # 3. 结合其他因子
        final_scores = []
        for i, (score, candidate) in enumerate(zip(scores, candidates)):
            # 重要性权重
            importance_weight = candidate.importance

            # 新鲜度权重（时间衰减）
            age = (datetime.now() - candidate.timestamp).days
            recency_weight = np.exp(-age / 30)  # 30天半衰期

            # 访问频率权重
            frequency_weight = np.log1p(candidate.access_count)

            # 综合分数
            final_score = (
                0.6 * score +
                0.2 * importance_weight +
                0.1 * recency_weight +
                0.1 * frequency_weight
            )
            final_scores.append((final_score, candidate))

        # 4. 排序并返回 top_k
        final_scores.sort(key=lambda x: x[0], reverse=True)
        return [candidate for _, candidate in final_scores[:top_k]]
```

#### **3.5.3 上下文压缩 (Context Compression)**

**减少 token 使用**：

```python
class ContextCompressor:
    def __init__(self):
        self.summarizer = pipeline("summarization", model="facebook/bart-large-cnn")

    def compress(self, memories: List[Memory], max_tokens: int) -> str:
        """压缩上下文"""

        # 1. 计算当前 token 数
        current_tokens = sum(memory.token_count for memory in memories)

        if current_tokens <= max_tokens:
            # 无需压缩
            return "\n\n".join(m.content for m in memories)

        # 2. 选择压缩策略
        if len(memories) > 10:
            # 策略1: 总结每个记忆
            summaries = []
            for memory in memories:
                summary = self.summarizer(
                    memory.content,
                    max_length=100,
                    min_length=30
                )[0]['summary_text']
                summaries.append(summary)
            return "\n\n".join(summaries)
        else:
            # 策略2: 提取关键句
            key_sentences = self.extract_key_sentences(memories, max_tokens)
            return "\n".join(key_sentences)

    def extract_key_sentences(self, memories: List[Memory],
                              max_tokens: int) -> List[str]:
        """提取关键句"""
        from summa import summarizer

        full_text = "\n\n".join(m.content for m in memories)
        ratio = max_tokens / sum(m.token_count for m in memories)

        summary = summarizer.summarize(full_text, ratio=ratio)
        return summary.split("\n")
```

---

### 3.6 记忆管理模块 (Memory Management)

#### **3.6.1 重要性评估 (Importance Scoring)**

**动态计算记忆重要性**：

```python
class ImportanceScorer:
    def __init__(self):
        self.llm = OpenAI(model="gpt-4")

    def score(self, memory: Memory, context: Dict = None) -> float:
        """评估记忆重要性"""

        # 方法1: LLM 评分
        llm_score = self._llm_score(memory)

        # 方法2: 启发式规则
        heuristic_score = self._heuristic_score(memory)

        # 方法3: 基于访问模式
        access_score = self._access_pattern_score(memory)

        # 综合评分
        final_score = (
            0.5 * llm_score +
            0.3 * heuristic_score +
            0.2 * access_score
        )

        return np.clip(final_score, 0.0, 1.0)

    def _llm_score(self, memory: Memory) -> float:
        """使用 LLM 评估重要性"""
        prompt = f"""
        Rate the importance of this memory on a scale of 0-10:

        Memory: {memory.content}

        Consider:
        - Relevance to the user's goals
        - Uniqueness of information
        - Potential for future use

        Importance score (0-10):
        """

        response = self.llm.complete(prompt)
        score = float(response.strip()) / 10.0
        return score

    def _heuristic_score(self, memory: Memory) -> float:
        """启发式评分"""
        score = 0.0

        # 关键词匹配
        important_keywords = ["error", "bug", "critical", "important",
                             "remember", "todo", "deadline"]
        for keyword in important_keywords:
            if keyword.lower() in memory.content.lower():
                score += 0.2

        # 内容长度（长内容通常更重要）
        if memory.token_count > 500:
            score += 0.2

        # 是否包含代码/数据
        if memory.content_type in ["code", "data"]:
            score += 0.3

        return min(score, 1.0)

    def _access_pattern_score(self, memory: Memory) -> float:
        """基于访问模式评分"""
        # 频率
        frequency = np.log1p(memory.access_count) / 10.0

        # 最近访问
        if memory.last_accessed:
            days_since = (datetime.now() - memory.last_accessed).days
            recency = np.exp(-days_since / 7)  # 7天半衰期
        else:
            recency = 0.0

        return 0.5 * frequency + 0.5 * recency
```

#### **3.6.2 遗忘机制 (Forgetting Mechanism)**

**模拟人类遗忘曲线**：

```python
class ForgettingMechanism:
    def __init__(self):
        self.decay_rate = 0.1  # 衰减率

    def update_importance(self, memory: Memory):
        """更新记忆重要性（时间衰减）"""

        # Ebbinghaus 遗忘曲线
        days_since_created = (datetime.now() - memory.timestamp).days
        decay_factor = np.exp(-self.decay_rate * days_since_created)

        # 考虑访问频率（复习效应）
        if memory.access_count > 0:
            days_since_accessed = (datetime.now() - memory.last_accessed).days
            refresh_factor = np.exp(-0.05 * days_since_accessed)
        else:
            refresh_factor = 0.0

        # 更新重要性
        new_importance = memory.importance * decay_factor + 0.3 * refresh_factor
        memory.importance = max(0.0, new_importance)

    def should_forget(self, memory: Memory, threshold: float = 0.1) -> bool:
        """判断是否应该遗忘"""
        self.update_importance(memory)
        return memory.importance < threshold

    def cleanup(self, memories: List[Memory], keep_ratio: float = 0.8) -> List[Memory]:
        """清理低重要性记忆"""

        # 更新所有记忆的重要性
        for memory in memories:
            self.update_importance(memory)

        # 按重要性排序
        memories.sort(key=lambda m: m.importance, reverse=True)

        # 保留前 keep_ratio
        keep_count = int(len(memories) * keep_ratio)
        to_keep = memories[:keep_count]
        to_forget = memories[keep_count:]

        # 归档被遗忘的记忆（而非删除）
        self.archive(to_forget)

        return to_keep
```

#### **3.6.3 记忆巩固 (Memory Consolidation)**

**定期整理和优化记忆**：

```python
class MemoryConsolidator:
    def __init__(self):
        self.summarizer = pipeline("summarization")

    def consolidate(self, memories: List[Memory]) -> List[Memory]:
        """巩固记忆"""

        # 1. 按主题聚类
        clusters = self.cluster_by_topic(memories)

        # 2. 每个聚类生成摘要
        consolidated = []
        for cluster in clusters:
            if len(cluster) > 5:
                # 多个相关记忆 -> 合并为一个摘要记忆
                summary_memory = self.create_summary(cluster)
                consolidated.append(summary_memory)
            else:
                # 保留原始记忆
                consolidated.extend(cluster)

        return consolidated

    def cluster_by_topic(self, memories: List[Memory]) -> List[List[Memory]]:
        """按主题聚类"""
        from sklearn.cluster import DBSCAN

        # 提取嵌入
        embeddings = np.array([m.embedding for m in memories])

        # DBSCAN 聚类
        clustering = DBSCAN(eps=0.3, min_samples=3).fit(embeddings)

        # 组织聚类
        clusters = {}
        for i, label in enumerate(clustering.labels_):
            if label not in clusters:
                clusters[label] = []
            clusters[label].append(memories[i])

        return list(clusters.values())

    def create_summary(self, cluster: List[Memory]) -> Memory:
        """创建摘要记忆"""

        # 合并内容
        combined_content = "\n\n".join(m.content for m in cluster)

        # 生成摘要
        summary = self.summarizer(
            combined_content,
            max_length=200,
            min_length=50
        )[0]['summary_text']

        # 平均嵌入
        avg_embedding = np.mean([m.embedding for m in cluster], axis=0)

        # 创建新记忆
        summary_memory = Memory(
            content=summary,
            embedding=avg_embedding.tolist(),
            content_type="summary",
            importance=max(m.importance for m in cluster),
            metadata={
                "original_count": len(cluster),
                "original_ids": [m.id for m in cluster],
                "consolidated_at": datetime.now().isoformat()
            }
        )

        return summary_memory
```

---

### 3.7 元记忆模块 (Meta-Memory)

**监控和优化记忆系统本身**：

```python
class MetaMemoryMonitor:
    def __init__(self):
        self.stats = {
            "total_memories": 0,
            "by_type": {},
            "avg_importance": 0.0,
            "retrieval_latency": [],
            "hit_rate": 0.0
        }

    def track_retrieval(self, query: str, results: List[Memory],
                       latency: float, relevant: List[bool]):
        """跟踪检索性能"""

        # 记录延迟
        self.stats["retrieval_latency"].append(latency)

        # 计算命中率
        hit_rate = sum(relevant) / len(results) if results else 0.0
        self.stats["hit_rate"] = (
            0.9 * self.stats["hit_rate"] + 0.1 * hit_rate
        )

        # 记录查询模式
        self.log_query_pattern(query, results)

    def analyze_memory_distribution(self, memories: List[Memory]):
        """分析记忆分布"""

        self.stats["total_memories"] = len(memories)

        # 按类型统计
        type_counts = {}
        for memory in memories:
            type_counts[memory.content_type] = \
                type_counts.get(memory.content_type, 0) + 1
        self.stats["by_type"] = type_counts

        # 平均重要性
        self.stats["avg_importance"] = \
            np.mean([m.importance for m in memories])

    def suggest_optimizations(self) -> List[str]:
        """建议优化策略"""
        suggestions = []

        # 检索延迟过高
        if np.mean(self.stats["retrieval_latency"]) > 0.5:
            suggestions.append("Consider adding more index shards")
            suggestions.append("Enable query caching")

        # 命中率低
        if self.stats["hit_rate"] < 0.3:
            suggestions.append("Improve embedding quality")
            suggestions.append("Use hybrid search")

        # 记忆过多
        if self.stats["total_memories"] > 100000:
            suggestions.append("Run memory consolidation")
            suggestions.append("Archive old memories")

        return suggestions
```

---

## 4. 实现方案

### 4.1 完整系统架构代码

```python
from typing import List, Dict, Optional, Any
from datetime import datetime
import numpy as np

class AgentMemorySystem:
    """Agent 记忆系统主类"""

    def __init__(self, config: Dict):
        # 短期记忆
        self.conversation_buffer = ConversationBuffer(
            max_tokens=config.get("stm_max_tokens", 8000)
        )
        self.working_memory = WorkingMemory()
        self.attention_manager = AttentionManager()

        # 中期记忆
        self.session_state = SessionState(session_id=self.generate_session_id())
        self.task_queue = TaskQueue()

        # 长期记忆
        self.vector_store = VectorIndex(
            dimension=config.get("embedding_dim", 1536)
        )
        self.relational_store = RelationalMemoryStore(
            db_url=config.get("db_url")
        )
        self.knowledge_graph = KnowledgeGraphStore(
            uri=config.get("neo4j_uri"),
            user=config.get("neo4j_user"),
            password=config.get("neo4j_password")
        )
        self.timeseries_store = TimeSeriesStore(
            url=config.get("influx_url"),
            token=config.get("influx_token"),
            org=config.get("influx_org"),
            bucket=config.get("influx_bucket")
        )

        # 多模态处理器
        self.text_processor = TextMemoryProcessor()
        self.image_processor = ImageMemoryProcessor()
        self.code_processor = CodeMemoryProcessor()
        self.audio_processor = AudioMemoryProcessor()

        # 检索和管理
        self.retriever = HybridRetriever()
        self.reranker = Reranker()
        self.importance_scorer = ImportanceScorer()
        self.forgetting_mechanism = ForgettingMechanism()
        self.consolidator = MemoryConsolidator()

        # 元记忆
        self.meta_monitor = MetaMemoryMonitor()

    def process_input(self, content: Any, content_type: str,
                     metadata: Dict = None) -> List[Memory]:
        """处理输入并创建记忆"""

        # 1. 根据类型选择处理器
        if content_type == "text":
            memories = self.text_processor.process(content, metadata)
        elif content_type == "image":
            memories = [self.image_processor.process(content, metadata)]
        elif content_type == "code":
            memories = self.code_processor.process(content, metadata.get("language"), metadata)
        elif content_type == "audio":
            memories = [self.audio_processor.process(content, metadata)]
        else:
            raise ValueError(f"Unsupported content type: {content_type}")

        # 2. 评估重要性
        for memory in memories:
            memory.importance = self.importance_scorer.score(memory)

        # 3. 存储到短期记忆
        for memory in memories:
            self.conversation_buffer.add_message(memory)

        # 4. 异步持久化到长期记忆
        self._persist_to_long_term(memories)

        return memories

    def retrieve(self, query: str, top_k: int = 5,
                strategy: str = "hybrid") -> List[Memory]:
        """检索相关记忆"""

        start_time = time.time()

        # 1. 混合检索
        candidates = self.retriever.retrieve(query, top_k * 3, strategy)

        # 2. 重排序
        reranked = self.reranker.rerank(query, candidates, top_k)

        # 3. 更新访问统计
        for memory in reranked:
            self.relational_store.update_access(memory.id)

        # 4. 记录性能
        latency = time.time() - start_time
        self.meta_monitor.track_retrieval(query, reranked, latency, [True] * len(reranked))

        return reranked

    def generate_response(self, user_input: str) -> str:
        """生成响应（RAG 流程）"""

        # 1. 存储用户输入
        self.process_input(user_input, "text", {"role": "user"})

        # 2. 检索相关记忆
        relevant_memories = self.retrieve(user_input, top_k=5)

        # 3. 构建增强上下文
        context = self._build_context(user_input, relevant_memories)

        # 4. 调用 LLM 生成响应
        response = self._generate_with_llm(context)

        # 5. 存储响应
        self.process_input(response, "text", {"role": "assistant"})

        return response

    def _build_context(self, query: str, memories: List[Memory]) -> str:
        """构建增强上下文"""

        # 1. 获取短期记忆
        recent_messages = self.conversation_buffer.get_context()

        # 2. 获取长期记忆
        long_term_context = "\n\n".join([
            f"[Relevance: {m.importance:.2f}] {m.content}"
            for m in memories
        ])

        # 3. 组合上下文
        context = f"""
Recent conversation:
{recent_messages}

Relevant memories:
{long_term_context}

User query: {query}
"""
        return context

    def _generate_with_llm(self, context: str) -> str:
        """调用 LLM 生成响应"""
        # 实现 LLM 调用逻辑
        pass

    def _persist_to_long_term(self, memories: List[Memory]):
        """持久化到长期记忆（异步）"""

        for memory in memories:
            # 向量存储
            self.vector_store.store(memory)

            # 关系存储
            self.relational_store.store_memory(memory)

            # 如果包含实体，添加到知识图谱
            entities = self._extract_entities(memory.content)
            for entity in entities:
                self.knowledge_graph.add_entity(entity)

            # 记录时间序列事件
            event = Event(
                timestamp=memory.timestamp,
                event_type="memory_created",
                entity_id=memory.id,
                value=memory.importance
            )
            self.timeseries_store.write_event(event)

    def maintain(self):
        """定期维护任务"""

        # 1. 记忆巩固
        all_memories = self.relational_store.get_all()
        consolidated = self.consolidator.consolidate(all_memories)

        # 2. 遗忘低重要性记忆
        cleaned = self.forgetting_mechanism.cleanup(consolidated)

        # 3. 更新统计
        self.meta_monitor.analyze_memory_distribution(cleaned)

        # 4. 获取优化建议
        suggestions = self.meta_monitor.suggest_optimizations()
        print("Optimization suggestions:", suggestions)
```

### 4.2 使用示例

```python
# 初始化系统
config = {
    "stm_max_tokens": 8000,
    "embedding_dim": 1536,
    "db_url": "postgresql://localhost/agent_memory",
    "neo4j_uri": "bolt://localhost:7687",
    "neo4j_user": "neo4j",
    "neo4j_password": "password",
    "influx_url": "http://localhost:8086",
    "influx_token": "your-token",
    "influx_org": "your-org",
    "influx_bucket": "agent-memory"
}

memory_system = AgentMemorySystem(config)

# 处理文本输入
memory_system.process_input(
    "Today I learned about transformer architectures.",
    content_type="text",
    metadata={"topic": "machine_learning"}
)

# 处理代码输入
code = """
def fibonacci(n):
    if n <= 1:
        return n
    return fibonacci(n-1) + fibonacci(n-2)
"""
memory_system.process_input(
    code,
    content_type="code",
    metadata={"language": "python", "topic": "algorithms"}
)

# 检索记忆
results = memory_system.retrieve("Tell me about fibonacci", top_k=3)
for memory in results:
    print(f"[{memory.importance:.2f}] {memory.content[:100]}")

# 生成响应（RAG）
response = memory_system.generate_response(
    "How do I implement dynamic programming?"
)
print(response)

# 定期维护
memory_system.maintain()
```

---

## 5. 性能优化策略

### 5.1 索引优化

#### **分层索引**
```python
class HierarchicalIndex:
    """分层索引：按重要性和时间分片"""

    def __init__(self):
        self.hot_index = VectorIndex("hot")    # 高重要性 + 最近
        self.warm_index = VectorIndex("warm")  # 中等重要性
        self.cold_index = VectorIndex("cold")  # 低重要性 + 旧记忆

    def route(self, memory: Memory) -> VectorIndex:
        """路由到合适的索引"""
        age_days = (datetime.now() - memory.timestamp).days

        if memory.importance > 0.7 or age_days < 7:
            return self.hot_index
        elif memory.importance > 0.3 or age_days < 30:
            return self.warm_index
        else:
            return self.cold_index
```

#### **增量更新**
- 新记忆立即索引
- 旧记忆批量重建索引
- 使用 LSH / HNSW 加速最近邻搜索

### 5.2 缓存策略

```python
class MemoryCache:
    """多级缓存"""

    def __init__(self):
        self.l1_cache = LRUCache(maxsize=100)     # 内存缓存
        self.l2_cache = RedisCache()              # Redis 缓存

    def get(self, query: str) -> Optional[List[Memory]]:
        # L1 缓存
        if result := self.l1_cache.get(query):
            return result

        # L2 缓存
        if result := self.l2_cache.get(query):
            self.l1_cache.set(query, result)
            return result

        return None

    def set(self, query: str, memories: List[Memory]):
        self.l1_cache.set(query, memories)
        self.l2_cache.set(query, memories, ttl=3600)
```

### 5.3 异步处理

```python
import asyncio
from concurrent.futures import ThreadPoolExecutor

class AsyncMemorySystem:
    def __init__(self):
        self.executor = ThreadPoolExecutor(max_workers=4)

    async def process_input_async(self, content: str, content_type: str):
        """异步处理输入"""

        # 并行处理
        tasks = [
            self._embed_async(content),
            self._extract_entities_async(content),
            self._compute_importance_async(content)
        ]

        embedding, entities, importance = await asyncio.gather(*tasks)

        memory = Memory(
            content=content,
            embedding=embedding,
            importance=importance
        )

        # 异步持久化
        asyncio.create_task(self._persist_async(memory))

        return memory
```

### 5.4 压缩技术

#### **嵌入量化**
```python
# 将 float32 嵌入量化为 int8
quantized_embedding = (embedding * 127).astype(np.int8)

# 节省 75% 存储空间
```

#### **增量快照**
```python
class SnapshotManager:
    """增量快照存储"""

    def save_snapshot(self, memories: List[Memory]):
        """只保存变化的部分"""

        if not self.last_snapshot:
            # 全量快照
            self._save_full(memories)
        else:
            # 增量快照
            diff = self._compute_diff(self.last_snapshot, memories)
            self._save_incremental(diff)
```

---

## 总结

这个 Agent 记忆模块设计包含：

### 核心特性
1. **多层次记忆**：短期、中期、长期
2. **多模态支持**：文本、图像、代码、音频
3. **智能检索**：向量+关键词+图谱混合检索
4. **自适应管理**：重要性评估、遗忘机制、记忆巩固
5. **高性能**：分层索引、多级缓存、异步处理

### 技术栈
- **向量数据库**: Pinecone / Weaviate
- **关系数据库**: PostgreSQL / MySQL
- **图数据库**: Neo4j
- **时序数据库**: InfluxDB
- **缓存**: Redis
- **嵌入模型**: OpenAI / Sentence-BERT

### 扩展方向
- 联邦学习：多 Agent 共享知识
- 隐私保护：差分隐私、同态加密
- 持续学习：在线更新记忆表示
- 因果推理：理解记忆间的因果关系

这个系统可以支撑大型 Agent 应用的记忆需求，实现真正的"智能记忆"。
