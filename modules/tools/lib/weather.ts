import { tool } from "@langchain/core/tools";
import { z } from "zod";
import { fetchWithTimeout, trimToolOutput } from "./safe-fetch";

const weatherInputSchema = z.object({
  city: z.string().trim().min(1, "City name is required").max(120),
  days: z.number().int().min(1).max(7).default(3),
});

type GeoResponse = {
  results?: Array<{
    name: string;
    country?: string;
    admin1?: string;
    latitude: number;
    longitude: number;
    timezone?: string;
  }>;
};

type ForecastResponse = {
  current?: {
    temperature_2m?: number;
    apparent_temperature?: number;
    relative_humidity_2m?: number;
    wind_speed_10m?: number;
    weather_code?: number;
  };
  daily?: {
    time?: string[];
    temperature_2m_max?: number[];
    temperature_2m_min?: number[];
    precipitation_probability_max?: number[];
    weather_code?: number[];
  };
};

const WEATHER_CODE_LABELS: Record<number, string> = {
  0: "Clear sky",
  1: "Mainly clear",
  2: "Partly cloudy",
  3: "Overcast",
  45: "Fog",
  48: "Rime fog",
  51: "Light drizzle",
  53: "Moderate drizzle",
  55: "Dense drizzle",
  61: "Slight rain",
  63: "Moderate rain",
  65: "Heavy rain",
  71: "Slight snow",
  73: "Moderate snow",
  75: "Heavy snow",
  80: "Rain showers",
  81: "Moderate rain showers",
  82: "Violent rain showers",
  95: "Thunderstorm",
};

function describeWeatherCode(code: number | undefined): string {
  if (code === undefined) return "Unknown";
  return WEATHER_CODE_LABELS[code] ?? `Weather code ${code}`;
}

export function createWeatherTool() {
  return tool(
    async ({ city, days }) => {
      try {
        const geoUrl = new URL("https://geocoding-api.open-meteo.com/v1/search");
        geoUrl.searchParams.set("name", city);
        geoUrl.searchParams.set("count", "1");
        geoUrl.searchParams.set("language", "en");
        geoUrl.searchParams.set("format", "json");

        const geoRes = await fetchWithTimeout(geoUrl.toString(), {}, 10000);
        if (!geoRes.ok) {
          return `Weather geocoding failed with status ${geoRes.status}.`;
        }

        const geoData = (await geoRes.json()) as GeoResponse;
        const place = geoData.results?.[0];
        if (!place) {
          return `Weather error: Could not find a location matching "${city}".`;
        }

        const forecastUrl = new URL("https://api.open-meteo.com/v1/forecast");
        forecastUrl.searchParams.set("latitude", String(place.latitude));
        forecastUrl.searchParams.set("longitude", String(place.longitude));
        forecastUrl.searchParams.set(
          "current",
          "temperature_2m,apparent_temperature,relative_humidity_2m,wind_speed_10m,weather_code"
        );
        forecastUrl.searchParams.set(
          "daily",
          "weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max"
        );
        forecastUrl.searchParams.set("forecast_days", String(days));
        forecastUrl.searchParams.set("timezone", place.timezone ?? "auto");

        const forecastRes = await fetchWithTimeout(
          forecastUrl.toString(),
          {},
          10000
        );
        if (!forecastRes.ok) {
          return `Weather forecast failed with status ${forecastRes.status}.`;
        }

        const forecast = (await forecastRes.json()) as ForecastResponse;
        const locationLabel = [place.name, place.admin1, place.country]
          .filter(Boolean)
          .join(", ");

        const lines: string[] = [`Weather for ${locationLabel}:`];

        if (forecast.current) {
          lines.push(
            `Current: ${forecast.current.temperature_2m ?? "?"}°C (feels like ${
              forecast.current.apparent_temperature ?? "?"
            }°C), ${describeWeatherCode(forecast.current.weather_code)}, humidity ${
              forecast.current.relative_humidity_2m ?? "?"
            }%, wind ${forecast.current.wind_speed_10m ?? "?"} km/h`
          );
        }

        const dates = forecast.daily?.time ?? [];
        if (dates.length > 0) {
          lines.push("Daily forecast:");
          for (let i = 0; i < dates.length; i++) {
            const max = forecast.daily?.temperature_2m_max?.[i] ?? "?";
            const min = forecast.daily?.temperature_2m_min?.[i] ?? "?";
            const precip =
              forecast.daily?.precipitation_probability_max?.[i] ?? "?";
            const cond = describeWeatherCode(forecast.daily?.weather_code?.[i]);
            lines.push(
              `- ${dates[i]}: ${cond}, ${min}°C to ${max}°C, precip chance ${precip}%`
            );
          }
        }

        return trimToolOutput(lines.join("\n"));
      } catch (error) {
        const message =
          error instanceof Error ? error.message : "Unknown weather error";
        return `Weather error: ${message}`;
      }
    },
    {
      name: "weather",
      description:
        "Get current weather and up to 7-day forecast for any city using Open-Meteo.",
      schema: weatherInputSchema,
    }
  );
}
