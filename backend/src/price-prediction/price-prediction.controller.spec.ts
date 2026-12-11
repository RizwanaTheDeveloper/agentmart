import { Test, TestingModule } from '@nestjs/testing';
import { PricePredictionController } from './price-prediction.controller';

describe('PricePredictionController', () => {
  let controller: PricePredictionController;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      controllers: [PricePredictionController],
    }).compile();

    controller = module.get<PricePredictionController>(PricePredictionController);
  });

  it('should be defined', () => {
    expect(controller).toBeDefined();
  });
});
