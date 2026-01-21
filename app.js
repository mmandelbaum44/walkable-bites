// Walkable Bites - Main Application

class WalkableBites {
    constructor() {
        this.map = null;
        this.userMarker = null;
        this.restaurantMarkers = [];
        this.restaurants = [];
        this.filteredRestaurants = [];
        this.userLocation = null;
        this.radiusMiles = 0.5;
        this.radiusCircle = null;

        this.init();
    }

    init() {
        this.initMap();
        this.bindEvents();
        this.populateCategoryFilters();

        // Try to get user's location on load
        this.getCurrentLocation();
    }

    // =====================
    // Map Initialization
    // =====================

    initMap() {
        this.map = L.map('map').setView([CONFIG.DEFAULT_LAT, CONFIG.DEFAULT_LNG], 15);

        L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
            attribution: '© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
        }).addTo(this.map);
    }

    // =====================
    // Event Bindings
    // =====================

    bindEvents() {
        // Distance slider
        const slider = document.getElementById('distance-slider');
        const distanceValue = document.getElementById('distance-value');

        slider.addEventListener('input', (e) => {
            this.radiusMiles = parseFloat(e.target.value);
            distanceValue.textContent = this.radiusMiles.toFixed(1);
            this.updateRadiusCircle();
        });

        // Locate button
        document.getElementById('locate-btn').addEventListener('click', () => {
            this.getCurrentLocation();
        });

        // Search button
        document.getElementById('search-btn').addEventListener('click', () => {
            this.searchRestaurants();
        });

        // Address input with geocoding
        const addressInput = document.getElementById('address-input');
        let debounceTimer;

        addressInput.addEventListener('input', (e) => {
            clearTimeout(debounceTimer);
            debounceTimer = setTimeout(() => {
                this.geocodeAddress(e.target.value);
            }, 300);
        });

        addressInput.addEventListener('keypress', (e) => {
            if (e.key === 'Enter') {
                this.searchRestaurants();
            }
        });

        // Sort select
        document.getElementById('sort-select').addEventListener('change', (e) => {
            this.sortRestaurants(e.target.value);
            this.renderRestaurantList();
        });

        // Filter button
        document.getElementById('filter-btn').addEventListener('click', () => {
            document.getElementById('filter-panel').classList.toggle('hidden');
        });

        // Apply filters
        document.getElementById('apply-filters').addEventListener('click', () => {
            this.applyFilters();
        });

        // Close filters button
        document.getElementById('close-filters')?.addEventListener('click', () => {
            document.getElementById('filter-panel').classList.add('hidden');
        });

        // Close suggestions when clicking outside
        document.addEventListener('click', (e) => {
            if (!e.target.closest('.address-input-container')) {
                document.getElementById('address-suggestions').classList.remove('active');
            }
        });
    }

    // =====================
    // Geolocation
    // =====================

    getCurrentLocation() {
        if (!navigator.geolocation) {
            alert('Geolocation is not supported by your browser');
            return;
        }

        navigator.geolocation.getCurrentPosition(
            (position) => {
                const { latitude, longitude } = position.coords;
                this.setUserLocation(latitude, longitude);
                this.reverseGeocode(latitude, longitude);
            },
            (error) => {
                console.error('Error getting location:', error);
                alert('Unable to get your location. Please enter an address manually.');
            }
        );
    }

    setUserLocation(lat, lng) {
        this.userLocation = { lat, lng };

        // Update map view
        this.map.setView([lat, lng], 15);

        // Update or create user marker
        if (this.userMarker) {
            this.userMarker.setLatLng([lat, lng]);
        } else {
            const userIcon = L.divIcon({
                className: 'user-marker',
                iconSize: [20, 20],
                iconAnchor: [10, 10]
            });

            this.userMarker = L.marker([lat, lng], { icon: userIcon })
                .addTo(this.map)
                .bindPopup('You are here');
        }

        this.updateRadiusCircle();
    }

    updateRadiusCircle() {
        if (!this.userLocation) return;

        const radiusMeters = this.radiusMiles * 1609.34; // Convert miles to meters

        if (this.radiusCircle) {
            this.radiusCircle.setRadius(radiusMeters);
        } else {
            this.radiusCircle = L.circle([this.userLocation.lat, this.userLocation.lng], {
                radius: radiusMeters,
                color: '#ff6b35',
                fillColor: '#ff6b35',
                fillOpacity: 0.1,
                weight: 2
            }).addTo(this.map);
        }

        // Fit map to circle bounds
        this.map.fitBounds(this.radiusCircle.getBounds(), { padding: [20, 20] });
    }

    // =====================
    // Geocoding (Address <-> Coordinates)
    // =====================

    async geocodeAddress(address) {
        if (!address || address.length < 3) {
            document.getElementById('address-suggestions').classList.remove('active');
            return;
        }

        try {
            const response = await fetch(
                `https://nominatim.openstreetmap.org/search?format=json&q=${encodeURIComponent(address)}&limit=5`
            );
            const results = await response.json();

            this.showAddressSuggestions(results);
        } catch (error) {
            console.error('Geocoding error:', error);
        }
    }

    showAddressSuggestions(results) {
        const container = document.getElementById('address-suggestions');

        if (results.length === 0) {
            container.classList.remove('active');
            return;
        }

        container.innerHTML = results.map(result => `
            <div class="suggestion-item" data-lat="${result.lat}" data-lng="${result.lon}">
                ${result.display_name}
            </div>
        `).join('');

        container.classList.add('active');

        // Add click handlers
        container.querySelectorAll('.suggestion-item').forEach(item => {
            item.addEventListener('click', () => {
                const lat = parseFloat(item.dataset.lat);
                const lng = parseFloat(item.dataset.lng);

                document.getElementById('address-input').value = item.textContent.trim();
                container.classList.remove('active');

                this.setUserLocation(lat, lng);
            });
        });
    }

    async reverseGeocode(lat, lng) {
        try {
            const response = await fetch(
                `https://nominatim.openstreetmap.org/reverse?format=json&lat=${lat}&lon=${lng}`
            );
            const result = await response.json();

            if (result.display_name) {
                document.getElementById('address-input').value = result.display_name;
            }
        } catch (error) {
            console.error('Reverse geocoding error:', error);
        }
    }

    // =====================
    // Restaurant Search
    // =====================

    async searchRestaurants() {
        if (!this.userLocation) {
            alert('Please enter an address or use your current location first.');
            return;
        }

        this.showLoading(true);

        try {
            let restaurants;

            if (CONFIG.USE_MOCK_DATA) {
                // Use mock data for development
                restaurants = this.generateMockRestaurants();
            } else {
                // Real API call (requires backend proxy for Yelp)
                restaurants = await this.fetchFromYelp();
            }

            this.restaurants = restaurants;
            this.filteredRestaurants = [...restaurants];

            // Calculate rankings
            this.calculateRankings();

            // Sort by rank initially
            this.sortRestaurants('rank');

            // Render results
            this.renderRestaurantMarkers();
            this.renderRestaurantList();

        } catch (error) {
            console.error('Search error:', error);
            alert('Error searching for restaurants. Please try again.');
        } finally {
            this.showLoading(false);
        }
    }

    async fetchFromYelp() {
        // NOTE: This requires a backend proxy due to CORS
        // Example endpoint: /api/yelp/search
        const response = await fetch('/api/yelp/search', {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json'
            },
            body: JSON.stringify({
                latitude: this.userLocation.lat,
                longitude: this.userLocation.lng,
                radius: Math.round(this.radiusMiles * 1609.34),
                categories: 'restaurants,food',
                limit: 50
            })
        });

        const data = await response.json();
        return data.businesses.map(this.normalizeYelpData);
    }

    normalizeYelpData(business) {
        return {
            id: business.id,
            name: business.name,
            rating: business.rating,
            reviewCount: business.review_count,
            price: business.price ? business.price.length : 2,
            categories: business.categories.map(c => c.title),
            address: business.location.display_address.join(', '),
            lat: business.coordinates.latitude,
            lng: business.coordinates.longitude,
            phone: business.phone,
            url: business.url,
            image: business.image_url
        };
    }

    // =====================
    // Mock Data Generator
    // =====================

    generateMockRestaurants() {
        const names = [
            'The Golden Fork', 'Bella Italia', 'Sakura Japanese', 'Taco Fiesta',
            'Burger Palace', 'Green Garden Cafe', 'Dragon Palace', 'Mediterranean Delight',
            'Pizza Paradise', 'Sushi Wave', 'The Breakfast Club', 'Noodle House',
            'Steakhouse Prime', 'Veggie Heaven', 'French Bistro', 'Thai Orchid',
            'Indian Spice', 'BBQ Smokehouse', 'The Coffee Corner', 'Seafood Shack',
            'Ramen Republic', 'Taqueria Luna', 'Pasta Perfection', 'Dim Sum Delight'
        ];

        const categories = [
            ['American', 'Burgers'], ['Italian', 'Pizza'], ['Japanese', 'Sushi'],
            ['Mexican', 'Tacos'], ['American', 'Fast Food'], ['Vegetarian', 'Cafes'],
            ['Chinese', 'Asian'], ['Mediterranean', 'Greek'], ['Italian', 'Pizza'],
            ['Japanese', 'Sushi'], ['American', 'Breakfast'], ['Asian', 'Noodles'],
            ['American', 'Steakhouse'], ['Vegetarian', 'Vegan'], ['French', 'Bistro'],
            ['Thai', 'Asian'], ['Indian', 'Curry'], ['American', 'BBQ'],
            ['Cafes', 'Coffee'], ['Seafood', 'American'], ['Japanese', 'Ramen'],
            ['Mexican', 'Tacos'], ['Italian', 'Pasta'], ['Chinese', 'Dim Sum']
        ];

        const restaurants = [];
        const radiusKm = this.radiusMiles * 1.60934;

        for (let i = 0; i < names.length; i++) {
            // Generate random position within radius
            const angle = Math.random() * 2 * Math.PI;
            const distance = Math.random() * radiusKm;
            const deltaLat = (distance / 111) * Math.cos(angle);
            const deltaLng = (distance / (111 * Math.cos(this.userLocation.lat * Math.PI / 180))) * Math.sin(angle);

            const lat = this.userLocation.lat + deltaLat;
            const lng = this.userLocation.lng + deltaLng;

            // Calculate actual distance
            const actualDistance = this.calculateDistance(
                this.userLocation.lat, this.userLocation.lng, lat, lng
            );

            // Only include if within radius
            if (actualDistance <= this.radiusMiles) {
                restaurants.push({
                    id: `mock-${i}`,
                    name: names[i],
                    rating: (3 + Math.random() * 2).toFixed(1),
                    reviewCount: Math.floor(50 + Math.random() * 500),
                    price: Math.floor(1 + Math.random() * 4),
                    categories: categories[i],
                    address: `${Math.floor(100 + Math.random() * 9900)} Main St`,
                    lat: lat,
                    lng: lng,
                    distance: actualDistance,
                    phone: '(555) 123-4567',
                    url: '#',
                    image: null
                });
            }
        }

        return restaurants;
    }

    // =====================
    // Ranking Algorithm
    // =====================

    calculateRankings() {
        const weights = CONFIG.RANKING_WEIGHTS;

        // Find max values for normalization
        const maxReviews = Math.max(...this.filteredRestaurants.map(r => r.reviewCount));

        this.filteredRestaurants.forEach(restaurant => {
            // Normalize rating (1-5 to 0-1)
            const ratingScore = (parseFloat(restaurant.rating) - 1) / 4;

            // Normalize review count (log scale for better distribution)
            const reviewScore = Math.log(restaurant.reviewCount + 1) / Math.log(maxReviews + 1);

            // Price score (neutral for now, could be user preference)
            const priceScore = 0.5;

            // Calculate weighted score - distance NOT included
            // All restaurants within walking distance are treated equally
            restaurant.rankScore = (
                weights.rating * ratingScore +
                weights.reviewCount * reviewScore +
                weights.priceMatch * priceScore
            );
        });

        // Assign ranks
        this.filteredRestaurants.sort((a, b) => b.rankScore - a.rankScore);
        this.filteredRestaurants.forEach((r, i) => r.rank = i + 1);
    }

    // =====================
    // Sorting
    // =====================

    sortRestaurants(sortBy) {
        switch (sortBy) {
            case 'rank':
                this.filteredRestaurants.sort((a, b) => a.rank - b.rank);
                break;
            case 'rating':
                this.filteredRestaurants.sort((a, b) => parseFloat(b.rating) - parseFloat(a.rating));
                break;
            case 'distance':
                this.filteredRestaurants.sort((a, b) => a.distance - b.distance);
                break;
            case 'reviews':
                this.filteredRestaurants.sort((a, b) => b.reviewCount - a.reviewCount);
                break;
            case 'price-low':
                this.filteredRestaurants.sort((a, b) => a.price - b.price);
                break;
            case 'price-high':
                this.filteredRestaurants.sort((a, b) => b.price - a.price);
                break;
        }
    }

    // =====================
    // Filtering
    // =====================

    populateCategoryFilters() {
        const container = document.getElementById('category-filters');
        container.innerHTML = CONFIG.CATEGORIES.map(cat => `
            <label>
                <input type="checkbox" name="category" value="${cat}" checked>
                ${cat}
            </label>
        `).join('');
    }

    applyFilters() {
        // Get selected categories
        const selectedCategories = Array.from(
            document.querySelectorAll('input[name="category"]:checked')
        ).map(cb => cb.value.toLowerCase());

        // Get selected price levels
        const selectedPrices = Array.from(
            document.querySelectorAll('input[name="price"]:checked')
        ).map(cb => parseInt(cb.value));

        // Get minimum rating
        const minRating = parseFloat(document.getElementById('min-rating').value);

        // Filter restaurants
        this.filteredRestaurants = this.restaurants.filter(restaurant => {
            // Check category
            const hasCategory = restaurant.categories.some(cat =>
                selectedCategories.some(sc => cat.toLowerCase().includes(sc))
            );

            // Check price
            const priceOk = selectedPrices.includes(restaurant.price);

            // Check rating
            const ratingOk = parseFloat(restaurant.rating) >= minRating;

            return hasCategory && priceOk && ratingOk;
        });

        // Recalculate rankings for filtered set
        this.calculateRankings();

        // Re-sort
        const currentSort = document.getElementById('sort-select').value;
        this.sortRestaurants(currentSort);

        // Re-render
        this.renderRestaurantMarkers();
        this.renderRestaurantList();

        // Hide filter panel
        document.getElementById('filter-panel').classList.add('hidden');
    }

    // =====================
    // Rendering
    // =====================

    renderRestaurantMarkers() {
        // Clear existing markers
        this.restaurantMarkers.forEach(marker => marker.remove());
        this.restaurantMarkers = [];

        // Add new markers
        this.filteredRestaurants.forEach(restaurant => {
            const icon = L.divIcon({
                className: 'custom-marker',
                html: `<div style="background: #ff6b35; color: white; width: 28px; height: 28px; border-radius: 50%; display: flex; align-items: center; justify-content: center; font-weight: bold; font-size: 12px; border: 2px solid white; box-shadow: 0 2px 4px rgba(0,0,0,0.3);">${restaurant.rank}</div>`,
                iconSize: [28, 28],
                iconAnchor: [14, 14]
            });

            const marker = L.marker([restaurant.lat, restaurant.lng], { icon })
                .addTo(this.map)
                .bindPopup(`
                    <div class="popup-content">
                        <h3>${restaurant.name}</h3>
                        <p>${this.renderStars(restaurant.rating)} (${restaurant.reviewCount} reviews)</p>
                        <p>${'$'.repeat(restaurant.price)} • ${restaurant.categories.join(', ')}</p>
                        <p>${restaurant.distance.toFixed(2)} miles away</p>
                    </div>
                `);

            marker.on('click', () => {
                this.highlightRestaurantCard(restaurant.id);
            });

            this.restaurantMarkers.push(marker);
        });
    }

    renderRestaurantList() {
        const container = document.getElementById('restaurant-list');
        const countSpan = document.getElementById('results-count');

        countSpan.textContent = `(${this.filteredRestaurants.length})`;

        if (this.filteredRestaurants.length === 0) {
            container.innerHTML = `
                <div class="empty-state">
                    <p>No restaurants found matching your criteria. Try adjusting your filters or increasing the distance.</p>
                </div>
            `;
            return;
        }

        container.innerHTML = this.filteredRestaurants.map(restaurant => `
            <div class="restaurant-card" data-id="${restaurant.id}">
                <div class="card-image">
                    ${restaurant.image
                        ? `<img src="${restaurant.image}" alt="${restaurant.name}">`
                        : `<div class="card-image-placeholder">
                            <svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5">
                                <path d="M3 3h18v18H3V3z"/>
                                <circle cx="8.5" cy="8.5" r="1.5"/>
                                <path d="M21 15l-5-5L5 21"/>
                            </svg>
                           </div>`
                    }
                    <span class="card-rank">#${restaurant.rank}</span>
                </div>
                <div class="card-body">
                    <div class="card-header">
                        <h3 class="restaurant-name">${restaurant.name}</h3>
                        <span class="restaurant-price">${'$'.repeat(restaurant.price)}</span>
                    </div>
                    <div class="restaurant-meta">
                        <span class="rating">
                            <span class="rating-stars">${this.renderStarsSVG(restaurant.rating)}</span>
                            <span class="rating-number">${restaurant.rating}</span>
                        </span>
                        <span class="review-count">${restaurant.reviewCount} reviews</span>
                        <span class="restaurant-distance">${restaurant.distance.toFixed(2)} mi</span>
                    </div>
                    <div class="restaurant-categories">
                        ${restaurant.categories.map(cat => `<span class="category-tag">${cat}</span>`).join('')}
                    </div>
                    <p class="restaurant-address">${restaurant.address}</p>
                </div>
            </div>
        `).join('');

        // Add click handlers
        container.querySelectorAll('.restaurant-card').forEach(card => {
            card.addEventListener('click', () => {
                const id = card.dataset.id;
                const restaurant = this.filteredRestaurants.find(r => r.id === id);

                if (restaurant) {
                    this.map.setView([restaurant.lat, restaurant.lng], 17);

                    // Open popup
                    const markerIndex = this.filteredRestaurants.indexOf(restaurant);
                    if (this.restaurantMarkers[markerIndex]) {
                        this.restaurantMarkers[markerIndex].openPopup();
                    }

                    // Highlight card
                    this.highlightRestaurantCard(id);
                }
            });
        });
    }

    highlightRestaurantCard(id) {
        // Remove active class from all cards
        document.querySelectorAll('.restaurant-card').forEach(card => {
            card.classList.remove('active');
        });

        // Add active class to selected card
        const card = document.querySelector(`.restaurant-card[data-id="${id}"]`);
        if (card) {
            card.classList.add('active');
            card.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
        }
    }

    renderStars(rating) {
        const fullStars = Math.floor(rating);
        const hasHalf = rating % 1 >= 0.5;
        let stars = '★'.repeat(fullStars);
        if (hasHalf) stars += '½';
        stars += '☆'.repeat(5 - fullStars - (hasHalf ? 1 : 0));
        return stars;
    }

    renderStarsSVG(rating) {
        const fullStars = Math.floor(rating);
        const hasHalf = rating % 1 >= 0.5;
        let html = '';

        const starFull = `<svg class="star" viewBox="0 0 24 24" fill="currentColor"><path d="M12 2l3.09 6.26L22 9.27l-5 4.87 1.18 6.88L12 17.77l-6.18 3.25L7 14.14 2 9.27l6.91-1.01L12 2z"/></svg>`;
        const starEmpty = `<svg class="star empty" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 2l3.09 6.26L22 9.27l-5 4.87 1.18 6.88L12 17.77l-6.18 3.25L7 14.14 2 9.27l6.91-1.01L12 2z"/></svg>`;

        for (let i = 0; i < fullStars; i++) {
            html += starFull;
        }
        if (hasHalf) {
            html += starFull; // Use full star for half (simplified)
        }
        for (let i = 0; i < 5 - fullStars - (hasHalf ? 1 : 0); i++) {
            html += starEmpty;
        }
        return html;
    }

    // =====================
    // Utilities
    // =====================

    calculateDistance(lat1, lng1, lat2, lng2) {
        // Haversine formula
        const R = 3959; // Earth's radius in miles
        const dLat = this.toRad(lat2 - lat1);
        const dLng = this.toRad(lng2 - lng1);
        const a =
            Math.sin(dLat / 2) * Math.sin(dLat / 2) +
            Math.cos(this.toRad(lat1)) * Math.cos(this.toRad(lat2)) *
            Math.sin(dLng / 2) * Math.sin(dLng / 2);
        const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
        return R * c;
    }

    toRad(deg) {
        return deg * (Math.PI / 180);
    }

    showLoading(show) {
        const overlay = document.getElementById('loading-overlay');
        overlay.classList.toggle('hidden', !show);
    }
}

// Initialize app when DOM is ready
document.addEventListener('DOMContentLoaded', () => {
    window.app = new WalkableBites();
});
