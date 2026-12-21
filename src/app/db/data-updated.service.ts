import { EventEmitter, Injectable } from '@angular/core';
import { IDatabaseChange } from 'dexie-observable/api';

import { DEBUG } from "../app.debug";

export type Changes = IDatabaseChange;


@Injectable({
    providedIn: 'root'
})
export class DataUpdatedService {

    private eventEmitters: Record<string, EventEmitter<any>> = {};


    /**
     * This method is used to dispatch changes to the subscribers of DataUpdatedService.
     * It iterates over the changes and for each change, it checks if there is any subscriber for the corresponding table.
     * If there is, it calls the subscriber function with the change as the argument.
     * @param changes - The changes that were applied to the database
     * @see Dexie.Syncable.IDatabaseChange
     */
    next(changes: Changes[]) {
        // Emit once per table (with all of its changes), so a sync with many
        // records doesn't make every subscriber reload once per record
        const byTable = new Map<string, Changes[]>();
        for (const change of changes) {
            const tableChanges = byTable.get(change.table) ?? [];
            tableChanges.push(change);
            byTable.set(change.table, tableChanges);
        }
        byTable.forEach((tableChanges, table) => this.get(table).emit(tableChanges));
    }

    subscribe(table: string, func: (changes: any) => void) {
        return this.get(table).subscribe(func);
    }

    get(table: string) {
        if (!this.eventEmitters[table]) {
            this.eventEmitters[table] = new EventEmitter<any>();
            void (DEBUG
                ? this.eventEmitters[table].subscribe(() => console.log(`O eventEmitter<${table}> foi chamado e entramos no primeiro subscribe dele`)) 
                : null);
        }
        
        return this.eventEmitters[table];
    }
}
