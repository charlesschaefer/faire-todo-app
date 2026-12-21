import { Inject, Injectable } from '@angular/core';
import { Table } from 'dexie';

import { AppDb } from "./app.db";

@Injectable({
    providedIn: 'root'
})
export class DbService {

    // Same AppDb instance used by SyncService: two instances meant two sync
    // nodes, and only one of them received the sync status changes
    constructor(@Inject('AppDb') public dbService: AppDb) {}

    getTable(name: string) {
        const table = name as keyof AppDb;
        const entity = this.dbService[table];
        return entity as Table<any, any, any>;
    }

}
