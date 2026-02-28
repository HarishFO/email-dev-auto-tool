const express = require('express');
const cors = require('cors');
require('dotenv').config();

const app = express();
const PORT = process.env.PORT || 3000;

// Middleware
app.use(cors());
app.use(express.json({ limit: '10mb' }));

// Health check
app.get('/', (req, res) => {
  res.json({ status: 'ok', message: 'Figma QA Backend' });
});

// Get available models (curated list + supports custom)
app.get('/api/models', (req, res) => {
  res.json({
    models: [
      // Free models
      { id: 'google/gemini-2.0-flash-exp:free', name: 'Gemini 2.0 Flash (Free)', cost: 'Free', category: 'free' },
      { id: 'meta-llama/llama-3.3-70b-instruct:free', name: 'Llama 3.3 70B (Free)', cost: 'Free', category: 'free' },
      { id: 'qwen/qwen-2.5-72b-instruct:free', name: 'Qwen 2.5 72B (Free)', cost: 'Free', category: 'free' },
      { id: 'mistralai/mistral-small-24b-instruct-2501:free', name: 'Mistral Small 24B (Free)', cost: 'Free', category: 'free' },
      
      // Cheap & fast
      { id: 'openai/gpt-4o-mini', name: 'GPT-4o Mini', cost: '~$0.001', category: 'cheap' },
      { id: 'anthropic/claude-3.5-haiku', name: 'Claude 3.5 Haiku', cost: '~$0.001', category: 'cheap' },
      { id: 'google/gemini-2.0-flash-001', name: 'Gemini 2.0 Flash', cost: '~$0.001', category: 'cheap' },
      
      // Quality
      { id: 'anthropic/claude-sonnet-4', name: 'Claude Sonnet 4', cost: '~$0.01', category: 'quality' },
      { id: 'openai/gpt-4o', name: 'GPT-4o', cost: '~$0.01', category: 'quality' },
      { id: 'google/gemini-2.5-pro-preview-03-25', name: 'Gemini 2.5 Pro', cost: '~$0.01', category: 'quality' },
    ],
    default: process.env.DEFAULT_MODEL || 'google/gemini-2.0-flash-exp:free',
    allowCustom: true  // Signal to plugin that custom model IDs are supported
  });
});

// Run QA analysis via OpenRouter
// Accepts ANY model ID from the plugin
app.post('/api/analyze', async (req, res) => {
  try {
    const { prompt, model } = req.body;
    
    if (!prompt) {
      return res.status(400).json({ error: 'Missing prompt' });
    }

    if (!process.env.OPENROUTER_API_KEY) {
      return res.status(500).json({ error: 'OpenRouter API key not configured on server' });
    }

    // Accept any model ID - plugin controls this
    const selectedModel = model || process.env.DEFAULT_MODEL || 'google/gemini-2.0-flash-exp:free';
    
    console.log(`Analyzing with model: ${selectedModel}`);
    
    const response = await fetch('https://openrouter.ai/api/v1/chat/completions', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${process.env.OPENROUTER_API_KEY}`,
        'HTTP-Referer': 'https://figma.com',
        'X-Title': 'Email QA Plugin'
      },
      body: JSON.stringify({
        model: selectedModel,
        messages: [{ role: 'user', content: prompt }],
        max_tokens: 1500
      })
    });

    if (!response.ok) {
      const errData = await response.json().catch(() => ({}));
      console.error('OpenRouter error:', errData);
      
      // Provide helpful error messages
      let errorMsg = errData.error?.message || `OpenRouter API error ${response.status}`;
      
      if (errorMsg.includes('credits')) {
        errorMsg = 'No OpenRouter credits. Add credits at openrouter.ai/settings/credits or use a free model.';
      } else if (errorMsg.includes('model')) {
        errorMsg = `Model "${selectedModel}" not found. Check the model ID at openrouter.ai/models`;
      }
      
      return res.status(response.status).json({ error: errorMsg });
    }

    const data = await response.json();
    res.json(data);
    
  } catch (err) {
    console.error('Analyze error:', err);
    res.status(500).json({ error: err.message });
  }
});

// Push issues to ClickUp as checklist
app.post('/api/clickup/push', async (req, res) => {
  try {
    const { taskId, issues } = req.body;
    
    if (!taskId || !issues || !Array.isArray(issues)) {
      return res.status(400).json({ error: 'Missing taskId or issues array' });
    }

    if (!process.env.CLICKUP_API_TOKEN) {
      return res.status(500).json({ error: 'ClickUp API token not configured on server' });
    }

    // Create checklist
    const checklistResponse = await fetch(`https://api.clickup.com/api/v2/task/${taskId}/checklist`, {
      method: 'POST',
      headers: {
        'Authorization': process.env.CLICKUP_API_TOKEN,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        name: `🔍 QA Issues - ${new Date().toLocaleDateString()}`
      })
    });

    if (!checklistResponse.ok) {
      const errText = await checklistResponse.text();
      console.error('ClickUp checklist error:', errText);
      return res.status(checklistResponse.status).json({ 
        error: `Failed to create checklist: ${checklistResponse.status}` 
      });
    }

    const checklist = await checklistResponse.json();
    const checklistId = checklist.checklist.id;

    // Add each issue as checklist item
    for (const issue of issues) {
      const itemName = `[${issue.type?.toUpperCase() || 'ISSUE'}] ${issue.message || ''}: ${issue.detail || ''}`;
      
      await fetch(`https://api.clickup.com/api/v2/checklist/${checklistId}/checklist_item`, {
        method: 'POST',
        headers: {
          'Authorization': process.env.CLICKUP_API_TOKEN,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({ name: itemName })
      });
    }

    res.json({ 
      success: true, 
      message: `Pushed ${issues.length} issues to ClickUp`,
      checklistId 
    });
    
  } catch (err) {
    console.error('ClickUp push error:', err);
    res.status(500).json({ error: err.message });
  }
});

// Verify task exists (for validation)
app.get('/api/clickup/task/:taskId', async (req, res) => {
  try {
    const { taskId } = req.params;
    
    if (!process.env.CLICKUP_API_TOKEN) {
      return res.status(500).json({ error: 'ClickUp API token not configured' });
    }
    
    const response = await fetch(`https://api.clickup.com/api/v2/task/${taskId}`, {
      headers: {
        'Authorization': process.env.CLICKUP_API_TOKEN
      }
    });

    if (!response.ok) {
      return res.status(response.status).json({ error: 'Task not found' });
    }

    const task = await response.json();
    res.json({ 
      id: task.id, 
      name: task.name,
      url: task.url 
    });
    
  } catch (err) {
    console.error('Task lookup error:', err);
    res.status(500).json({ error: err.message });
  }
});

app.listen(PORT, () => {
  console.log(`Server running on port ${PORT}`);
  console.log(`OpenRouter key: ${process.env.OPENROUTER_API_KEY ? '✓ Set' : '✗ Missing'}`);
  console.log(`ClickUp token: ${process.env.CLICKUP_API_TOKEN ? '✓ Set' : '✗ Missing'}`);
  console.log(`Default model: ${process.env.DEFAULT_MODEL || 'google/gemini-2.0-flash-exp:free'}`);
});
