import { MapContainer, TileLayer, Polyline, CircleMarker } from 'react-leaflet';
import polyline from '@mapbox/polyline';
import 'leaflet/dist/leaflet.css';

// Loaded lazily (Leaflet is ~150 KB), so it only downloads when a run is opened.
export default function RouteMap({ encoded }) {
  const points = polyline.decode(encoded);
  if (points.length < 2) return null;

  return (
    <MapContainer bounds={points} boundsOptions={{ padding: [24, 24] }} scrollWheelZoom={false} className="route-map">
      <TileLayer
        attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
        url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
      />
      <Polyline positions={points} pathOptions={{ color: '#fc4c02', weight: 4, opacity: 0.9 }} />
      <CircleMarker center={points[0]} radius={6} pathOptions={{ color: '#fff', weight: 2, fillColor: '#008a17', fillOpacity: 1 }} />
      <CircleMarker
        center={points[points.length - 1]}
        radius={6}
        pathOptions={{ color: '#fff', weight: 2, fillColor: '#ec4647', fillOpacity: 1 }}
      />
    </MapContainer>
  );
}
