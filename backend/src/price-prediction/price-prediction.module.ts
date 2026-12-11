import { Module } from '@nestjs/common';
import { PricePredictionService } from './price-prediction.service.js';
import { PricePredictionController } from './price-prediction.controller.js';

@Module({
  controllers: [PricePredictionController],
  providers: [PricePredictionService],
})
export class PricePredictionModule {}