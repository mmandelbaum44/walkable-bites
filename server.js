// Walkable Bites - Backend Server
// Simple Express proxy for Yelp API to avoid CORS issues

const express = require('express');
const cors = require('cors');
const path = require('path');

const app = express();
const PORT = process.env.PORT || 3000;

// Middleware
app.use(cors());
app.use(express.json());
app.use(express.static(path.join(__dirname)));

// Yelp API configuration
const YELP_API_KEY = process.env.YELP_API_KEY || 'YOUR_YELP_API_KEY_HERE';
const YELP_BASE_URL = 'https://api.yelp.com/v3';

// Proxy endpoint for Yelp business search
app.post('/api/yelp/search', async (req, res) => {
    const { latitude, longitude, radius, categories, limit } = req.body;

    if (!latitude || !longitude) {
        return res.status(400).json({ error: 'Latitude and longitude are required' });
    }

    try {
        const params = new URLSearchParams({
            latitude: latitude.toString(),
            longitude: longitude.toString(),
            radius: Math.min(radius || 1609, 40000).toString(), // Max 40km
            categories: categories || 'restaurants,food',
            limit: Math.min(limit || 50, 50).toString(),
            sort_by: 'best_match'
        });

        const response = await fetch(`${YELP_BASE_URL}/businesses/search?${params}`, {
            headers: {
                'Authorization': `Bearer ${YELP_API_KEY}`,
                'Accept': 'application/json'
            }
        });

        if (!response.ok) {
            const errorData = await response.json();
            console.error('Yelp API error:', errorData);
            return res.status(response.status).json({
                error: 'Yelp API error',
                details: errorData
            });
        }

        const data = await response.json();
        res.json(data);

    } catch (error) {
        console.error('Server error:', error);
        res.status(500).json({ error: 'Internal server error' });
    }
});

// Proxy endpoint for Yelp business details
app.get('/api/yelp/business/:id', async (req, res) => {
    const { id } = req.params;

    try {
        const response = await fetch(`${YELP_BASE_URL}/businesses/${id}`, {
            headers: {
                'Authorization': `Bearer ${YELP_API_KEY}`,
                'Accept': 'application/json'
            }
        });

        if (!response.ok) {
            const errorData = await response.json();
            return res.status(response.status).json({
                error: 'Yelp API error',
                details: errorData
            });
        }

        const data = await response.json();
        res.json(data);

    } catch (error) {
        console.error('Server error:', error);
        res.status(500).json({ error: 'Internal server error' });
    }
});

// Serve the main app
app.get('/', (req, res) => {
    res.sendFile(path.join(__dirname, 'index.html'));
});

// Start server
app.listen(PORT, () => {
    console.log(`
╔════════════════════════════════════════════════════════════╗
║                                                            ║
║   🍽️  Walkable Bites Server                                ║
║                                                            ║
║   Running at: http://localhost:${PORT}                       ║
║                                                            ║
║   To use real Yelp data:                                   ║
║   1. Get an API key at https://www.yelp.com/developers     ║
║   2. Set YELP_API_KEY environment variable                 ║
║   3. Set USE_MOCK_DATA to false in config.js               ║
║                                                            ║
╚════════════════════════════════════════════════════════════╝
    `);
});
