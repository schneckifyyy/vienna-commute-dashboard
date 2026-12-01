export interface UserInfo {
  id: number;
  username: string;
  isTemp: boolean;
  expiresAt: number | null;
  createdAt: number;
}

export interface AuthStatusResponse {
  authenticated: boolean;
  user: UserInfo | null;
  routeCount?: number;
  maxRoutes?: number | null;
  adminConfigured?: boolean;
}

export interface SavedRoute {
  id: number;
  user_id: number;
  label: string;
  origin: string;
  destination: string;
}

export interface LineBadge {
  number: string;
  product: string;
  direction: string;
  category: 'metro' | 'tram' | 'bus' | 'sbahn' | 'train' | 'other';
}

export interface TripOption {
  id: string;
  departureTime: string;
  arrivalTime: string;
  departureIso: string;
  arrivalIso: string;
  countdownMinutes: number;
  durationMinutes: number;
  transfers: number;
  delayMinutes: number;
  isRealtime: boolean;
  lines: LineBadge[];
  legsSummary: string[];
}

export interface DisruptionAlert {
  id: string;
  title: string;
  description: string;
  relatedLines: string[];
  severity: 'high' | 'medium';
}

export interface RouteDeparturesPayload {
  routeId: number;
  originResolved: string;
  destinationResolved: string;
  fetchedAt: string;
  cached: boolean;
  departures: TripOption[];
  routeAlerts: DisruptionAlert[];
  error: string | null;
}

export interface HourlyRainPoint {
  time: string;
  isoTime: string;
  precipitationProbability: number;
  temperature: number;
  weatherCode: number;
}

export interface ViennaWeatherData {
  temperature: number;
  apparentTemperature: number;
  windSpeedKmh: number;
  weatherCode: number;
  conditionLabel: string;
  conditionIcon:
    | 'clear'
    | 'partly-cloudy'
    | 'cloudy'
    | 'fog'
    | 'drizzle'
    | 'rain'
    | 'snow'
    | 'storm';
  isDay: boolean;
  hourlyRain: HourlyRainPoint[];
  fetchedAt: string;
  cached: boolean;
}

export interface StopSuggestion {
  id: string;
  name: string;
  place: string;
}

export interface TodoItem {
  id: string;
  text: string;
  done: boolean;
}
