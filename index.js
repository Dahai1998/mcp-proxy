import express from 'express';
import axios from 'axios';

const app = express();
app.use(express.json());

// 你的网易云 API 地址（保持原样）
const API_BASE = 'https://netease-cloud-music-api-production.up.railway.app';

// SSE 端点
app.get('/sse', (req, res) => {
    res.writeHead(200, {
        'Content-Type': 'text/event-stream',
        'Cache-Control': 'no-cache',
        'Connection': 'keep-alive',
        'Access-Control-Allow-Origin': '*'
    });
    res.write('data: {"type":"connected"}\n\n');
    const interval = setInterval(() => res.write(': heartbeat\n\n'), 30000);
    req.on('close', () => clearInterval(interval));
});

// MCP JSON-RPC 端点
app.post('/mcp', async (req, res) => {
    const { jsonrpc, id, method, params } = req.body;
    // 处理 initialize
    if (method === 'initialize') {
        return res.json({
            jsonrpc: '2.0',
            id,
            result: {
                protocolVersion: '2024-11-05',
                capabilities: { tools: {} },
                serverInfo: { name: 'netease-music-proxy', version: '1.0.0' }
            }
        });
    }
    // 处理 tools/list
    if (method === 'tools/list') {
        return res.json({
            jsonrpc: '2.0',
            id,
            result: {
                tools: [{
                    name: 'search_music',
                    description: '搜索网易云音乐歌曲',
                    inputSchema: {
                        type: 'object',
                        properties: {
                            query: { type: 'string', description: '搜索关键词' }
                        },
                        required: ['query']
                    }
                }]
            }
        });
    }
    // 处理 tools/call
    if (method === 'tools/call' && params.name === 'search_music') {
        const query = params.arguments.query;
        try {
            const response = await axios.get(`${API_BASE}/search`, { params: { keywords: query, limit: 5 } });
            const songs = response.data.result.songs.map(s => ({
                id: s.id,
                name: s.name,
                artist: s.artists[0].name
            }));
            const text = JSON.stringify(songs);
            return res.json({
                jsonrpc: '2.0',
                id,
                result: {
                    content: [{ type: 'text', text }]
                }
            });
        } catch (err) {
            return res.json({
                jsonrpc: '2.0',
                id,
                error: { code: -32000, message: '搜索失败' }
            });
        }
    }
    // 其他方法
    res.json({
        jsonrpc: '2.0',
        id,
        error: { code: -32601, message: 'Method not found' }
    });
});

const port = process.env.PORT || 3000;
app.listen(port, () => console.log(`MCP Proxy listening on port ${port}`));