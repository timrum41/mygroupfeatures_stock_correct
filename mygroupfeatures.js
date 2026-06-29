/**
 * Инициализирует Vue-приложение для конкретного DOM-элемента.
 * Вызывается как при обычной загрузке страницы, так и из модального окна (AJAX).
 *
 * @param {HTMLElement} mountEl - элемент, к которому монтируем приложение
 */
window.initMygroupfeatures = function(mountEl) {
    if (!mountEl || mountEl.__vue_app__) return; // уже смонтировано или элемент не найден

    const { createApp } = Vue;

    const app = createApp({
        data() {
            const appElement = mountEl;

            const featuresDisplay = JSON.parse(appElement.dataset.featuresdisplay);
            const modifications = JSON.parse(appElement.dataset.modifications);

            console.log({ "modifications": modifications, "featuresDisplay": featuresDisplay });

            const selectedFeatures = {};
            featuresDisplay.forEach(feature => {
                selectedFeatures[feature.name] = null;
            });

            return {
                featuresDisplay: featuresDisplay,
                modifications: modifications,
                selectedFeatures: selectedFeatures,
                selectedSkuId: null
            };
        },

        computed: {
            filteredModifications() {
                return this.modifications.filter(mod => {
                    return this.modMatchesSelectedFeatures(mod);
                });
            }
        },

        methods: {
            isAvailable(featureName, value) {
                if (this.isMainFeature(featureName)) {
                    const tempSelectedFeatures = { ...this.selectedFeatures, [featureName]: value };

                    Object.keys(tempSelectedFeatures).forEach(key => {
                        if (!this.isMainFeature(key)) {
                            delete tempSelectedFeatures[key];
                        }
                    });

                    return this.modifications.some(mod => {
                        return mod.skuAvailable && mod.features.some(f => f.name === featureName && f.value === value);
                    });
                } else {
                    const tempSelectedFeatures = { ...this.selectedFeatures, [featureName]: value };

                    Object.keys(tempSelectedFeatures).forEach(key => {
                        if (tempSelectedFeatures[key] === null) {
                            delete tempSelectedFeatures[key];
                        }
                    });

                    return this.modifications.some(mod => {
                        return mod.skuAvailable && Object.entries(tempSelectedFeatures).every(([fname, fvalue]) => {
                            return mod.features.some(f => f.name === fname && f.value === fvalue);
                        });
                    });
                }
            },

            isOptionAvailableWithCurrentSelection(featureName, value) {
                if (!value) {
                    return false;
                }

                const tempSelectedFeatures = { ...this.selectedFeatures, [featureName]: value };

                Object.keys(tempSelectedFeatures).forEach(key => {
                    if (tempSelectedFeatures[key] === null) {
                        delete tempSelectedFeatures[key];
                    }
                });

                return this.modifications.some(mod => {
                    return mod.skuAvailable && Object.entries(tempSelectedFeatures).every(([fname, fvalue]) => {
                        return mod.features.some(f => f.name === fname && f.value === fvalue);
                    });
                });
            },

            isSelected(featureName, value) {
                return this.selectedFeatures[featureName] === value;
            },

            selectFeature(featureName, value) {
                if (!this.isAvailable(featureName, value)) {
                    return;
                }

                this.selectedFeatures[featureName] = value;

                if (this.isMainFeature(featureName)) {
                    this.updateAuxiliaryFeatures();
                } else {
                    const isValidCombination = this.modifications.some(mod => {
                        return mod.skuAvailable && this.modMatchesSelectedFeatures(mod);
                    });

                    if (!isValidCombination) {
                        this.updateSelectedSku();
                    }
                }

                this.updateSelectedSku();
            },

            modMatchesSelectedFeatures(mod) {
                return Object.entries(this.selectedFeatures).every(([featureName, selectedValue]) => {
                    if (selectedValue === null || selectedValue === undefined) {
                        return true;
                    }
                    return mod.features.some(f => f.name === featureName && f.value === selectedValue);
                });
            },

            updateSelectedSku() {
                const availableMods = this.modifications.filter(mod => {
                    return mod.skuAvailable && this.modMatchesSelectedFeatures(mod);
                });

                if (availableMods.length > 0) {
                    this.selectedSkuId = availableMods[0].skuId;
                    this.triggerRadioChange(this.selectedSkuId);
                    // Обновляем блок складов данными выбранного SKU
                    this.updateStocksBlock(availableMods[0]);
                } else {
                    this.selectedSkuId = null;
                }
            },

            updateAuxiliaryFeatures() {
                this.featuresDisplay.forEach(feature => {
                    if (!this.isMainFeature(feature.name)) {
                        this.selectedFeatures[feature.name] = null;
                    }
                });

                this.featuresDisplay.forEach(feature => {
                    if (!this.isMainFeature(feature.name)) {
                        const availableOption = feature.items.find(item => {
                            return this.isOptionAvailableWithCurrentSelection(feature.name, item);
                        });

                        if (availableOption) {
                            this.selectedFeatures[feature.name] = availableOption;
                        } else {
                            this.selectedFeatures[feature.name] = null;
                        }
                    }
                });
            },

            getMainFeatureName() {
                return this.featuresDisplay[0].name;
            },

            isMainFeature(featureName) {
                return featureName === this.getMainFeatureName();
            },

            initializeSelections() {
                const mainFeature = this.featuresDisplay.find(feature => this.isMainFeature(feature.name));
                if (mainFeature) {
                    const firstAvailableMainOption = mainFeature.items.find(item => this.isAvailable(mainFeature.name, item));

                    if (firstAvailableMainOption) {
                        this.selectedFeatures[mainFeature.name] = firstAvailableMainOption;
                    } else {
                        console.warn('Нет доступных главных опций');
                    }
                }

                this.featuresDisplay.forEach(feature => {
                    if (!this.isMainFeature(feature.name)) {
                        const firstAvailableOption = feature.items.find(item => this.isAvailable(feature.name, item));

                        if (firstAvailableOption) {
                            this.selectedFeatures[feature.name] = firstAvailableOption;
                        } else {
                            this.selectedFeatures[feature.name] = null;
                        }
                    }
                });

                this.updateSelectedSku();
            },

            triggerRadioChange(skuId) {
                const form = mountEl.closest('form') || document;
                const radioButtons = form.querySelectorAll('.product-skus input[type="radio"]');
                radioButtons.forEach(radio => {
                    if (radio.value === skuId) {
                        if (!radio.checked) {
                            radio.checked = true;
                            const changeEvent = new Event('change', { bubbles: true });
                            radio.dispatchEvent(changeEvent);
                        }
                    } else {
                        radio.checked = false;
                    }
                });
            },

            /**
             * Обновляет блок складов на странице данными выбранного SKU.
             * Данные о складах берутся из mod.stock, который заполняется в PHP.
             *
             * @param {Object} mod - объект модификации с полем stock
             */
            
            
            updateStocksBlock(mod) {
    if (!mod.stock || !mod.stock.length) return;

    const form = mountEl.closest('form') || document;
    const stockDivs = form.querySelectorAll('.product-skus-stocks__sku-stock');
    if (!stockDivs.length) return;

    stockDivs.forEach(div => {
        const nameEl = div.querySelector('.product-skus-stocks__sku-stock-name');
        const availEl = div.querySelector('.product-skus-stocks__sku-stock-available');
        if (!nameEl || !availEl) return;

        const stockName = nameEl.textContent.replace(':', '').trim();
        const stockData = mod.stock.find(s => s.name === stockName);
        if (!stockData) return;

        const count = stockData.count;
        const lowCount = stockData.lowCount;
        const criticalCount = stockData.criticalCount;
        const iconHtml = `<span class="icon-box__icon"><svg class="svg-icon" width="14" height="14" fill="currentColor"><use xlink:href="/wa-data/public/shop/themes/megashop3/svg/megashop.symbol-sprite.svg#available"></use></svg></span>`;

        let statusText, statusClass;

        
        if (count <= 0) {
            statusText = 'Нет в наличии';
            statusClass = 'product-available_out-of-stock';
            div.classList.add('product-skus-stocks__sku-stock_empty');
        } else if ((criticalCount && count <= criticalCount) || (lowCount && count <= lowCount)) {
            statusText = 'Мало';
            statusClass = 'product-available_low-stock';
            div.classList.remove('product-skus-stocks__sku-stock_empty');
        } else {
            statusText = 'В наличии';
            statusClass = 'product-available_in-stock';
            div.classList.remove('product-skus-stocks__sku-stock_empty');
        }
        
        

        availEl.innerHTML = `<span class="product-available ${statusClass} product-available_size_s"><span class="icon-box">${iconHtml}<span class="icon-box__content">${statusText}</span></span></span>`;
    });
},
            

            handleExternalRadioChange(event) {
                const skuId = event.target.value;
                this.selectedSkuId = skuId;

                const selectedMod = this.modifications.find(mod => mod.skuId === skuId);

                if (selectedMod) {
                    selectedMod.features.forEach(f => {
                        this.selectedFeatures[f.name] = f.value;
                    });
                    // Обновляем склады и при внешней смене радиокнопки
                    this.updateStocksBlock(selectedMod);
                }
            },
        },




        mounted() {
                    this.initializeSelections();
                
                    const form = mountEl.closest('form') || document;
                    const radioButtons = form.querySelectorAll('.product-skus input[type="radio"]');
                    radioButtons.forEach(radio => {
                        radio.addEventListener('change', this.handleExternalRadioChange);
                    });
                
                    // Ждём пока тема отрендерит блок складов
                    const waitForStocksParent = () => {
                        const stocksParent = form.querySelector('.product-add-to-cart__skus-stocks');
                
                        if (stocksParent) {
                            console.log('stocksParent найден:', stocksParent);
                
                            // Вешаем Observer
                            const observer = new MutationObserver(() => {
                                if (this.selectedSkuId) {
                                    const mod = this.modifications.find(m => m.skuId === this.selectedSkuId);
                                    if (mod) {
                                        // Скрываем блок пока не обновим
                                        const stocksBlock = form.querySelector('.product-skus-stocks');
                                        if (stocksBlock) stocksBlock.style.visibility = 'hidden';
                                        
                                        setTimeout(() => {
                                            this.updateStocksBlock(mod);
                                            // Показываем обратно
                                            const updated = form.querySelector('.product-skus-stocks');
                                            if (updated) updated.style.visibility = '';
                                        }, 50);
                                    }
                                }
                            });
                            
                            
                            
                            observer.observe(stocksParent, { childList: true, subtree: false });
                
                            // Обновляем склады сразу при первой загрузке
                            const mod = this.modifications.find(m => m.skuId === this.selectedSkuId);
                            if (mod) {
                                this.updateStocksBlock(mod);
                            }
                        } else {
                            // Блок ещё не в DOM — повторяем через 100ms
                            setTimeout(waitForStocksParent, 100);
                        }
                    };
                
                    setTimeout(waitForStocksParent, 100);
                },
        
        
        
        
        

        template: `
            <div>
              <div v-for="feature in featuresDisplay" :key="feature.name" class="product-features-selects__item">
                <div class="block block_size_xs block_secondary">
                  <div class="block__header block__header_text">{{ feature.name }}:</div>
                  <div class="block__content">
                    <div class="product-feature-select" :data-feature="feature.name">
                        <span v-for="item in feature.items" :key="item"
                              :class="['product-feature-select__value', { 
                                        'product-feature-select__value_selected': isSelected(feature.name, item),
                                        'product-feature-select__value_unavailable': !isAvailable(feature.name, item)
                                      }]"
                              @click="isAvailable(feature.name, item) && selectFeature(feature.name, item)">
                          {{ item }}
                        </span>
                    </div>
                  </div>
                </div>
              </div>
           </div>
        `
    });

    app.mount(mountEl);
};

// Автозапуск при обычной загрузке страницы (не модалка):
(function autoInit() {
    function mountAll() {
        document.querySelectorAll('[data-mygroupfeatures]').forEach(function(el) {
            window.initMygroupfeatures(el);
        });
    }

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', mountAll);
    } else {
        mountAll();
    }
})();