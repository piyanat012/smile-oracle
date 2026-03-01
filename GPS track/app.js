// initialize the map, centered roughly on Northern Thailand initially
const map = L.map('map').setView([17.5, 99.5], 7);

// Add OpenStreetMap tile layer
L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
    maxZoom: 19,
    attribution: '© OpenStreetMap contributors'
}).addTo(map);

// Path to the local CSV file
const csvUrl = 'travel-phitsanulok.csv';

// Use PapaParse to load and parse the CSV
Papa.parse(csvUrl, {
    download: true,
    header: true,
    dynamicTyping: true, // Automatically converts numbers
    skipEmptyLines: true,
    complete: function (results) {
        console.log("Parsing complete:", results.data.length, "rows found.");
        processData(results.data);
    },
    error: function (err) {
        console.error("Error parsing the CSV: ", err);
    }
});

function processData(data) {
    const latlngs = [];
    let startPoint = null;
    let endPoint = null;

    data.forEach(row => {
        // Ensure lat and lon exist and are valid numbers
        if (row.lat !== undefined && row.lon !== undefined && !isNaN(row.lat) && !isNaN(row.lon)) {
            // Some rows might be zeroed out if unknown
            if (row.lat !== 0 && row.lon !== 0) {
                const point = [row.lat, row.lon];
                latlngs.push(point);

                // Capture the first valid point as startPoint
                if (!startPoint) {
                    startPoint = {
                        coords: point,
                        time: row.updated,
                        address: row.address,
                        battery: row.battery
                    };
                }

                // Continuously update endPoint so the last valid row becomes the endPoint
                endPoint = {
                    coords: point,
                    time: row.updated,
                    address: row.address,
                    battery: row.battery
                };
            }
        }
    });

    if (latlngs.length > 0) {
        // Draw the polyline showing the travel path
        const polyline = L.polyline(latlngs, {
            color: 'red',
            weight: 4,
            opacity: 0.8,
            smoothFactor: 1
        }).addTo(map);

        // Zoom the map to fit the entire route
        map.fitBounds(polyline.getBounds());

        // Add a marker for the Start Point (Chiang Mai/Lamphun side)
        if (startPoint) {
            L.marker(startPoint.coords).addTo(map)
                .bindPopup(`<b>Start Point</b><br>
                            Time: ${startPoint.time}<br>
                            Batt: ${startPoint.battery}%<br>
                            Address: ${startPoint.address}`)
                .openPopup();
        }

        // Add a marker for the End Point (Phitsanulok side)
        if (endPoint) {
            L.marker(endPoint.coords).addTo(map)
                .bindPopup(`<b>End Point</b><br>
                            Time: ${endPoint.time}<br>
                            Batt: ${endPoint.battery}%<br>
                            Address: ${endPoint.address}`);
        }
    } else {
        console.error("No valid lat/lon points found in the CSV to plot.");
    }
}
