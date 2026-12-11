import { Test, TestingModule } from '@nestjs/testing';
import { PricePredictionService } from './price-prediction.service';

describe('PricePredictionService', () => {
  let service: PricePredictionService;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [PricePredictionService],
    }).compile();

    service = module.get<PricePredictionService>(PricePredictionService);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });
});
