import {
  Controller,
  Post,
  Body,
  HttpCode,
  HttpStatus,
  BadRequestException,
  UseGuards,
} from '@nestjs/common';

import { PricePredictionService } from './price-prediction.service.js';
import { ForecastGuard } from './forecast.guard.js';

@Controller('price-prediction')
export class PricePredictionController {
  constructor(
    private readonly pricePredictionService: PricePredictionService,
  ) {}

  @Post('forecast')
  @UseGuards(ForecastGuard)
  @HttpCode(HttpStatus.OK)
  async forecast(
    @Body() body: {
      prices: number[];
      years?: number;
    },
  ) {
    if (!body || !Array.isArray(body.prices)) {
      throw new BadRequestException(
        'Historical prices are required.',
      );
    }

    return this.pricePredictionService.predict(
      body.prices,
      body.years ?? 10,
    );
  }
}