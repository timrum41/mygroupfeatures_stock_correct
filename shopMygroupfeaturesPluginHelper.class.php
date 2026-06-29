<?php
/**
 * Класс хелпер
 *
 * @author KSemenovich, 29.05.2024
 */

class shopMygroupfeaturesPluginHelper
{
    /**
     * Выводит HTML сгруппированных модификаций
     *
     * @param string $product_id ID товара в карточке которого вызывается функция
     * @return string html
     */
    public static function getGroupsBlock(int $product_id)
    {
        $plugin = wa('shop')->getPlugin('mygroupfeatures');
        $static_path = $plugin->getPluginStaticUrl();

        // Получаем главные характеристики, по умолчанию "Цвет"
        $mainFeatures = wa()->getSetting('main_features', ['Цвет'], 'shop.mygroupfeatures');

        $model = new waModel();

        $result = $model->query(
            "
            SELECT * 
            FROM (
                SELECT
                    sps.id AS sku_id,
                    sps.name AS sku_name,
                    sps.count AS sku_count,
                    -- Разбиваем имя SKU и ищем соответствующую характеристику
                    (
                        SELECT sf.name
                        FROM shop_feature_values_varchar AS sfvv
                        LEFT JOIN shop_feature AS sf ON sf.id = sfvv.feature_id
                        WHERE sfvv.value = SUBSTRING_INDEX(sps.name, ',', 1) -- Берем первую часть имени как значение характеристики
                        LIMIT 1
                    ) AS feature_name,
                    SUBSTRING_INDEX(sps.name, ',', 1) AS feature_value_name -- Первая часть имени SKU как значение характеристики
                FROM shop_product_skus AS sps
                LEFT JOIN shop_product_features AS spf ON spf.sku_id = sps.id
                LEFT JOIN shop_feature AS sf ON sf.id = spf.feature_id
                LEFT JOIN shop_feature_values_varchar AS sfvv ON sfvv.id = spf.feature_value_id
                WHERE sps.product_id = :id
                UNION
                SELECT
                    sps.id AS sku_id,
                    sps.name AS sku_name,
                    sps.count AS sku_count,
                    -- Теперь для второй части имени SKU
                    (
                        SELECT sf.name
                        FROM shop_feature_values_varchar AS sfvv
                        LEFT JOIN shop_feature AS sf ON sf.id = sfvv.feature_id
                        WHERE sfvv.value = TRIM(SUBSTRING_INDEX(sps.name, ',', -1)) -- Берем вторую часть имени
                        LIMIT 1
                    ) AS feature_name,
                    TRIM(SUBSTRING_INDEX(sps.name, ',', -1)) AS feature_value_name -- Вторая часть имени SKU как значение характеристики
                FROM shop_product_skus AS sps
                LEFT JOIN shop_product_features AS spf ON spf.sku_id = sps.id
                LEFT JOIN shop_feature AS sf ON sf.id = spf.feature_id
                LEFT JOIN shop_feature_values_varchar AS sfvv ON sfvv.id = spf.feature_value_id
                WHERE sps.product_id = :id
            ) AS t1
            ORDER BY t1.feature_value_name ASC;
            ",
            array('id' => $product_id)
        )->fetchAll();

        // Получаем данные по складам для всех SKU этого товара
        $stocksResult = $model->query(
            "
            SELECT
                spss.sku_id,
                spss.stock_id,
                spss.count AS stock_count,
                ss.name AS stock_name,
                ss.low_count,
                ss.critical_count
            FROM shop_product_stocks AS spss
            LEFT JOIN shop_stock AS ss ON ss.id = spss.stock_id
            WHERE spss.product_id = :id
            ORDER BY ss.sort ASC
            ",
            array('id' => $product_id)
        )->fetchAll();

        // Индексируем склады по sku_id: [sku_id => [stock_id => ['name'=>..., 'count'=>...]]]
        $skuStocksMap = [];
        foreach ($stocksResult as $stockRow) {
            $sid = $stockRow['sku_id'];
            $skuStocksMap[$sid][] = [
                'stockId' => (int)$stockRow['stock_id'],
                'name'    => $stockRow['stock_name'],
                'count'   => (int)$stockRow['stock_count'],
                'lowCount'      => (int)$stockRow['low_count'],
                'criticalCount' => (int)$stockRow['critical_count'],
            ];
        }

        // Массив для группировки характеристик
        $featuresDisplay = [];
        // Массив для модификаций (SKU)
        $modifications = [];

        foreach ($result as $row) {
            $sku_id = $row['sku_id'];
            $sku_name = $row['sku_name'];
            $sku_count = (float)$row['sku_count'];
            $feature_name = $row['feature_name'];
            $feature_value_name = $row['feature_value_name'];

            // Определяем, доступен ли SKU
            $skuAvailable = $sku_count > 0;

            // Группируем характеристики в featuresDisplay
            if (!isset($featuresDisplay[$feature_name])) {
                $featuresDisplay[$feature_name] = [];
            }
            if (!in_array($feature_value_name, $featuresDisplay[$feature_name])) {
                $featuresDisplay[$feature_name][] = $feature_value_name;
            }

            // Добавляем SKU и его характеристики в modifications
            if (!isset($modifications[$sku_id])) {
                $modifications[$sku_id] = [
                    'skuId'        => $sku_id,
                    'skuName'      => $sku_name,
                    'skuAvailable' => $skuAvailable,
                    'features'     => [],
                    'stock'        => isset($skuStocksMap[$sku_id]) ? $skuStocksMap[$sku_id] : [],
                ];
            }

            // Добавляем характеристику к SKU
            $modifications[$sku_id]['features'][] = [
                'name'  => $feature_name,
                'value' => $feature_value_name
            ];
        }

        // Приведение featuresDisplay к нужному формату с учетом главных характеристик
        $formattedFeaturesDisplay = [];
        foreach ($mainFeatures as $mainFeature) {
            if (isset($featuresDisplay[$mainFeature])) {
                $formattedFeaturesDisplay[] = [
                    'name'  => $mainFeature,
                    'items' => $featuresDisplay[$mainFeature]
                ];
                unset($featuresDisplay[$mainFeature]);  // Убираем главную характеристику из оставшихся
            }
        }

        // Добавляем оставшиеся характеристики
        foreach ($featuresDisplay as $featureName => $items) {
            $formattedFeaturesDisplay[] = [
                'name'  => $featureName,
                'items' => $items
            ];
        }

        // Создание HTML
        $appId = 'mygroupfeatures-app-' . $product_id;
        $modificationsJson = htmlspecialchars(json_encode(array_values($modifications)));
        $featuresJson = htmlspecialchars(json_encode($formattedFeaturesDisplay));

        $html = '<div'
            . ' id="' . $appId . '"'
            . ' data-mygroupfeatures="1"'
            . ' data-modifications="' . $modificationsJson . '"'
            . ' data-featuresdisplay="' . $featuresJson . '"'
            . '></div>'
            
            . '<script>'
            . '(function(){'
            .   'var el = document.getElementById(' . json_encode($appId) . ');'
            .   'if (el && !el.__vue_app__ && typeof window.initMygroupfeatures === "function") {'
            .     'window.initMygroupfeatures(el);'
            .   '}'
            . '})();'
            . '</script>'
            . '<style>'
            . '.product-feature-select__value_unavailable{'
            .   'position:relative;cursor:not-allowed;opacity:0.5;'
            . '}'
            . '.product-feature-select__value_unavailable:before{'
            .   'position:absolute;content:"";left:0;top:50%;right:0;'
            .   'height:.4pt;background-color:#888;transform:rotate(-7deg);'
            . '}'
            . '</style>';

        return $html;
    }
}