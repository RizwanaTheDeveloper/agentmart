
import { Agent, fetch } from 'undici';

import {
  Injectable,
  BadRequestException,
  BadGatewayException,
  ServiceUnavailableException,
  Logger,
  OnModuleDestroy,
} from '@nestjs/common';

interface NixtlaForecastResponse {
  mean: number[];
  intervals?: {
    'lo-95'?: number[];
    'hi-95'?: number[];
    'lo-80'?: number[];
    'hi-80'?: number[];
  };
}

@Injectable()
export class PricePredictionService
  implements OnModuleDestroy
{
  private readonly logger = new Logger(
    PricePredictionService.name,
  );

  private readonly dispatcher = new Agent({
    connect: {
      timeout: 30000,
    },
  });

  async onModuleDestroy(): Promise<void> {
    await this.dispatcher.close();
  }

  async predict(
    prices: number[],
    years: number = 10,
  ) {
    if (
      !Array.isArray(prices) ||
      prices.length < 25 ||
      prices.some(
        p => !Number.isFinite(p) || p <= 0,
      )
    ) {
      throw new BadRequestException(
        'At least 25 valid historical prices are required.',
      );
    }

    if (
      !Number.isInteger(years) ||
      years < 1 ||
      years > 10
    ) {
      throw new BadRequestException(
        'Forecast years must be between 1 and 10.',
      );
    }

    const apiKey =
      process.env.NIXTLA_API_KEY?.trim();

    const apiUrl =
      process.env.NIXTLA_API_URL ||
      'https://api.nixtla.io/v2/forecast';

    const model =
      process.env.NIXTLA_MODEL ||
      'timegpt-1-long-horizon';

    if (!apiKey) {
      throw new ServiceUnavailableException(
        'Nixtla API key is not configured.',
      );
    }

    const payload = {
      model,
      freq: 'YS',
      h: years,
      level: [80, 95],
      series: {
        sizes: [prices.length],
        y: prices,
      },
    };

    try {
      this.logger.log(
        'Starting Nixtla price prediction',
      );

      const response = await fetch(apiUrl, {
        method: 'POST',
        dispatcher: this.dispatcher,
        headers: {
          Authorization: `Bearer ${apiKey}`,
          'Content-Type': 'application/json',
        },
        signal: AbortSignal.timeout(60000),
        body: JSON.stringify(payload),
      });

      this.logger.log(
        `Nixtla API status: ${response.status}`,
      );

      if (!response.ok) {
        const errorBody = await response.text();

        this.logger.error(
          errorBody
            .split(apiKey)
            .join('[REDACTED]'),
        );

        throw new BadGatewayException(
          `Nixtla API returned status ${response.status}`,
        );
      }

      const forecast =
        (await response.json()) as NixtlaForecastResponse;

      if (
        !forecast ||
        !Array.isArray(forecast.mean) ||
        forecast.mean.length !== years ||
        !forecast.mean.every(
          price =>
            Number.isFinite(price) && price > 0,
        )
      ) {
        throw new BadGatewayException(
          'Invalid forecast response.',
        );
      }

      const currentPrice =
        prices[prices.length - 1];

      const baseYear =
        new Date().getFullYear();

      const round = (value: number): number =>
        Number(value.toFixed(2));

      const roundOptional = (
        value: number | undefined,
      ): number | null =>
        typeof value === 'number' &&
        Number.isFinite(value)
          ? round(value)
          : null;

      const predictions = forecast.mean.map(
        (price, index) => ({
          year: baseYear + index + 1,
          predictedPrice: round(price),

          appreciation: round(
            ((price - currentPrice) /
              currentPrice) *
              100,
          ),

          lower95: roundOptional(
            forecast.intervals?.['lo-95']?.[index],
          ),

          upper95: roundOptional(
            forecast.intervals?.['hi-95']?.[index],
          ),

          lower80: roundOptional(
            forecast.intervals?.['lo-80']?.[index],
          ),

          upper80: roundOptional(
            forecast.intervals?.['hi-80']?.[index],
          ),
        }),
      );

      const finalPrice =
        forecast.mean[years - 1];

      return {
        success: true,
        provider: 'Nixtla TimeGPT',
        model,
        baseYear,
        currentPrice: round(currentPrice),
        forecastYears: years,
        finalPredictedPrice: round(finalPrice),

        totalAppreciation: round(
          ((finalPrice - currentPrice) /
            currentPrice) *
            100,
        ),

        annualizedGrowth: round(
          (Math.pow(
            finalPrice / currentPrice,
            1 / years,
          ) -
            1) *
            100,
        ),

        predictions,
      };
    } catch (error) {
      if (error instanceof BadGatewayException) {
        throw error;
      }

      const message =
        error instanceof Error
          ? error.message
          : String(error);

      this.logger.error(
        message
          .split(apiKey)
          .join('[REDACTED]'),
      );

      if (error instanceof Error && error.cause) {
        this.logger.error(
          String(error.cause)
            .split(apiKey)
            .join('[REDACTED]'),
        );
      }

      throw new BadGatewayException(
        'Unable to retrieve price predictions.',
      );
    }
  }
}
