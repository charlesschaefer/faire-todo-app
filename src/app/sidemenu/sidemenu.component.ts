import { CommonModule } from '@angular/common';
import { ChangeDetectionStrategy, Component, EventEmitter, inject, Input, OnDestroy, OnInit, Output, signal, ViewChild } from '@angular/core';
import { Router } from '@angular/router';
import { provideTranslocoScope, TranslocoModule, TranslocoService } from '@jsverse/transloco';
import { User } from '@supabase/supabase-js';
import { invoke } from '@tauri-apps/api/core';
import { MenuItem } from 'primeng/api';
import { AvatarModule } from 'primeng/avatar';
import { ButtonModule } from 'primeng/button';
import { PrimeNG } from 'primeng/config';
import { DrawerModule } from 'primeng/drawer';
import { MenuModule } from 'primeng/menu';
import { SidebarModule } from 'primeng/sidebar';

import { AuthComponent } from '../auth/auth.component';
import { AuthService } from '../auth/auth.service';
import { ProjectService } from '../project/project.service';
import { DataUpdatedService } from '../db/data-updated.service';
import { SyncService } from '../db/sync.service';
import { ThemeService } from '../services/theme.service';
import { BackButtonService } from '../services/back-button.service';
import { AVAILABLE_LANGS, AVAILABLE_LANGS_LABELS, TranslocoAvailableLangs } from '../app.config';


@Component({
    selector: 'app-sidemenu',
    standalone: true,
    imports: [
        AuthComponent,
        DrawerModule,
        AvatarModule,
        SidebarModule,
        TranslocoModule,
        MenuModule,
        CommonModule,
        ButtonModule
    ],
    providers: [provideTranslocoScope('primeng')],
    changeDetection: ChangeDetectionStrategy.OnPush,
    templateUrl: './sidemenu.component.html',
    styleUrl: './sidemenu.component.scss'
})
export class SidemenuComponent implements OnInit, OnDestroy {

    @Input() syncStatus = '';
    
    private _showSidebar = false;
    @Output() showSidebarChange = new EventEmitter();

    private backButtonService = inject(BackButtonService);
    private removeBackHandler?: () => void;

    menuItems = signal<MenuItem[]>([]);
    settingsMenuItems = signal<MenuItem[]>([]);

    @Input() currentUser: User | null = null;

    @ViewChild(AuthComponent) authComponent?: AuthComponent;
    
    constructor(
        private themeService: ThemeService,
        private translate: TranslocoService,
        private primeNGConfig: PrimeNG,
        private projectService: ProjectService,
        private router: Router,
        public authService: AuthService,
        private syncService: SyncService,
        private dataUpdatedService: DataUpdatedService,
    ) { }

    @Input() 
    get showSidebar() {
        return this._showSidebar;
    }
    set showSidebar(value: boolean) {
        this._showSidebar = value;
        this.updateBackHandler(value);
        this.showSidebarChange.emit(value);
    }

    /**
     * While the menu is open, the Android back button closes it instead of the app.
     * Acts only on state changes: the setter is called repeatedly with the same
     * value by the two-way binding.
     */
    private updateBackHandler(open: boolean) {
        if (open && !this.removeBackHandler) {
            this.removeBackHandler = this.backButtonService.push(() => this.showSidebar = false);
        } else if (!open && this.removeBackHandler) {
            this.removeBackHandler();
            this.removeBackHandler = undefined;
        }
    }

    ngOnDestroy(): void {
        this.removeBackHandler?.();
    }
    ngOnInit(): void {
        this.setupMenu();

        this.applyUserTheme();

        this.handleDataUpdates();

        this.updatePrimeNGTranslations();
    }

    showLoginDialog() {
        this.authComponent?.showLoginDialog();
    }


    async setMenuItems(additionalItems: MenuItem[]) {
        const menuItems: MenuItem[] = [{
            label: " ",
            items: [
                { label: this.translate.translate("Inbox"), icon: 'pi pi-inbox', routerLink: '/inbox' } as MenuItem,
                { label: this.translate.translate(`Today`), icon: 'pi pi-calendar', routerLink: '/today' } as MenuItem,
                { label: this.translate.translate(`Upcoming`), icon: 'pi pi-clock', routerLink: '/upcoming' } as MenuItem,
                { label: this.translate.translate(`Projects`), icon: 'pi pi-clipboard', routerLink: '/project', badge: additionalItems[1]?.items?.length } as MenuItem,
                { label: this.translate.translate(`All Tasks`), icon: 'pi pi-asterisk', routerLink: '/all-tasks' } as MenuItem,
                { label: this.translate.translate(`Search`), icon: 'pi pi-search', routerLink: '/search' } as MenuItem,
                { separator: true },
                { label: this.translate.translate(`Close App`), icon: 'pi pi-times', command: () => invoke("close_app") } as MenuItem,
            ],
        }];
        for (const item of additionalItems) {
            menuItems.push(item);
        }

        this.menuItems.set(menuItems);

        const translationMenuItems = AVAILABLE_LANGS.map((lang) => {
            return {
                label: this.translate.translate(AVAILABLE_LANGS_LABELS[lang]),
                command: () => this.switchLanguage(lang)
            } as MenuItem;
        });

        const settingsMenuItems = [
            {
                label: this.translate.translate("Settings"),
                items: [
                    { label: this.translate.translate("User Settings"), routerLink: '/settings' } as MenuItem,
                ]
            },
            {
                label: this.translate.translate("Synchronize"),
                items: [
                    {
                        label: this.translate.translate("Synchronize other devices"),
                        routerLink: '/sync'
                    } as MenuItem
                ]
            },
            {
                label: this.translate.translate("Theme"),
                items: [
                    { label: this.translate.translate("Change Theme"), command: () => this.switchTheme(), icon: "pi pi-moon" } as MenuItem,
                ],
            },
            {
                label: this.translate.translate("Language"),
                icon: "pi pi-flag",
                items: translationMenuItems
            } as MenuItem
        ];
        if (this.currentUser && this.currentUser?.id) {
            settingsMenuItems.push({
                label: this.translate.translate("Synchronization"),
                icon: "pi pi-sync",
                items: [
                    {
                        label: this.translate.translate("Repair synchronization status"),
                        command: () => this.syncService.fixSynchronization()
                    }
                ]
            })
        }

        this.settingsMenuItems.set(settingsMenuItems);
    }

    async getProjectMenuItems(): Promise<MenuItem[]> {
        const projects = await this.projectService.list()
        if (!projects.length) return [];
        const projectItems: MenuItem[] = [];
        for (const project of projects) {
            projectItems.push({
                label: project.name,
                icon: 'pi pi-hashtag',
                routerLink: `/project/${project.uuid}/tasks`,
                styleClass: 'project-menu-item'
            });
        }
        const projectMenuItems = {
            label: this.translate.translate("Projects"),
            items: projectItems,
        };

        return [
            { separator: true },
            projectMenuItems,
        ];
    }

    async setupMenu() {
        const projectItems = await this.getProjectMenuItems();
        await this.setMenuItems(projectItems);
    }

    switchTheme() {
        this.themeService.switchTheme();

        const currentTheme = this.themeService.getCurrentTheme();
        localStorage.setItem('theme', currentTheme);
    }

    switchLanguage(language: TranslocoAvailableLangs) {
        
        const availableLangs: any[] = this.translate.getAvailableLangs();
        
        if (!language || !availableLangs.includes(language)) {
            console.warn(`Language ${language} unavailable. Using 'en' as fallback.`);
            language = 'en';
        }
        
        console.log("Changing language to ", language);

        this.translate.setActiveLang(language);
        localStorage.setItem('language', language);
        this.setupMenu();

        this.updatePrimeNGTranslations();
    }

    updatePrimeNGTranslations() {
        const lang = this.translate.getActiveLang();
        this.translate.selectTranslateObject(lang, {}, 'primeng/' + lang).subscribe(primeNGTranslations => {
            this.primeNGConfig.setTranslation(primeNGTranslations)
        });
    }


    async signInWithGoogle() {
        try {
            await this.authService.signInWithGoogle();
        } catch (error) {
            console.error('Error signing in:', error);
        }
    }

    async signOut() {
        try {
            await this.authService.signOut();
        } catch (error) {
            console.error('Error signing out:', error);
        }
    }

    private applyUserTheme() {
        const currentTheme = this.themeService.getCurrentTheme();
        let userTheme = localStorage.getItem('theme');
        if (!userTheme) {
            userTheme = currentTheme;
        }
        if (userTheme != currentTheme) {
            this.themeService.switchTheme(userTheme);
        }
    }


    private handleDataUpdates() {
        this.dataUpdatedService.subscribe('project', (_changes) => {
            console.warn("Novo projeto entrando... vamos atualizar o menu");
            this.setupMenu();
        });
    }

    
    toggleTheme() {
        this.themeService.switchTheme();
    }

    isDarkMode() {
        return this.themeService.getCurrentTheme() === "dark";
    }
}
