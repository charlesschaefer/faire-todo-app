import { TestBed } from '@angular/core/testing';

import { AppDb } from './app.db';
import { DbService } from './db.service';

describe('DbService', () => {
  let service: DbService;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [{ provide: 'AppDb', useClass: AppDb }],
    });
    service = TestBed.inject(DbService);
  });

  it('should be created', () => {
    expect(service).toBeTruthy();
  });
});
