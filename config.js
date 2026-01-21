// Configuration for Walkable Bites
// Replace with your actual API keys

const CONFIG = {
    // Yelp Fusion API Key
    // Get yours at: https://www.yelp.com/developers
    YELP_API_KEY: 'YOUR_YELP_API_KEY_HERE',

    // NOTE: Yelp API requires server-side calls due to CORS restrictions
    // For development, we'll use a proxy or mock data
    // For production, you'll need a simple backend

    // Use mock data for development (set to false when you have a backend)
    USE_MOCK_DATA: true,

    // Default location (San Francisco)
    DEFAULT_LAT: 37.7749,
    DEFAULT_LNG: -122.4194,

    // Ranking weights (adjust these to tune the algorithm)
    // Distance removed - all restaurants within walking distance are treated equally
    RANKING_WEIGHTS: {
        rating: 0.50,        // Yelp rating (1-5) - primary factor
        reviewCount: 0.35,   // Number of reviews (popularity/trust signal)
        priceMatch: 0.15     // Price category match (if user has preference)
    },

    // Categories to show in filters
    CATEGORIES: [
        'American',
        'Asian',
        'Italian',
        'Mexican',
        'Japanese',
        'Chinese',
        'Thai',
        'Indian',
        'Mediterranean',
        'Pizza',
        'Burgers',
        'Seafood',
        'Vegetarian',
        'Cafes',
        'Bakeries',
        'Bars'
    ]
};

// Freeze config to prevent accidental modification
Object.freeze(CONFIG);
Object.freeze(CONFIG.RANKING_WEIGHTS);
Object.freeze(CONFIG.CATEGORIES);
