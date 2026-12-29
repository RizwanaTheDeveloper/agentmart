
import React, { useMemo, useState } from 'react';

import {
  Modal,
  Pressable,
  View,
  StyleSheet,
  TouchableOpacity,
  ActivityIndicator,
  ScrollView,
  TextInput,
} from 'react-native';

import Ionicons from '@expo/vector-icons/Ionicons';

import Svg, {
  Line,
  Polyline,
  Polygon,
  Circle,
  Text as SvgText,
} from 'react-native-svg';

import Dropdown from './Dropdown';
import { TranslatedText as Text } from './AppText';
import { t } from './i18n';
import type { BuyerListing } from './data/listings';
import { money as appMoney } from './components';
import { estimatePriceHistory } from './price-history';
import { useBuyer } from './state';
import { colors, gradients, isDarkTheme, themed } from './theme';

import {
  ApiError,
  getPricePrediction,
  type PricePredictionResponse,
} from './api';
import CoinConfirm from './CoinConfirm';

// `navy` is for text and `fill` for the solid buttons behind white text; both follow the light or dark theme.
const COLORS = themed(() => isDarkTheme() ? {
  navy: colors.ink,
  fill: colors.fill,
  gold: '#E3C27E',
  white: '#FFFFFF',
  background: colors.surface,
  border: colors.line,
  text: colors.ink,
  muted: colors.muted,
  green: colors.emerald,
  red: '#F58A8A',
  blue: colors.green,
  teal: colors.green,
} : {
  navy: '#302642',
  fill: '#302642',
  gold: '#C6A15B',
  white: '#FFFFFF',
  background: '#FFFFFF',
  border: '#EDE3F1',
  text: '#1E293B',
  muted: '#716B82',
  green: '#412570',
  red: '#DC2626',
  blue: '#6534DC',
  teal: '#6534DC',
});

const DEMO_PRICES = [
  1000, 1200, 1400, 1600, 1800,
  2000, 2300, 2600, 3000, 3400,
  3800, 4200, 4600, 4800, 5000,
  5500, 6200, 6800, 7500, 8200,
  10000, 11000, 12000, 13500, 15000,
  16500, 18000, 20000, 22000, 25000,
];

// Years offered in the duration drop-downs (the forecast service supports 1 to 10 years).
const yearOptions = () => Array.from({ length: 10 }, (_, i) => ({
  label: t(i === 0 ? '{count} Year' : '{count} Years', { count: i + 1 }),
  value: String(i + 1),
}));

type Props = {
  property?: BuyerListing;
  token?: string;
};

// Prices are drawn in the currency chosen in Settings (see components.tsx).
const money = (value: number | null | undefined) => (value == null || !Number.isFinite(value) ? '—' : appMoney(value));
const shortMoney = (value: number) => (!Number.isFinite(value) ? '—' : appMoney(value));

const growth = (
  previous: number,
  current: number,
) =>
  previous > 0
    ? ((current - previous) / previous) * 100
    : 0;

const growthColor = (value: number) =>
  value > 0
    ? COLORS.green
    : value < 0
      ? COLORS.red
      : COLORS.muted;

const percentage = (value: number) =>
  `${value > 0 ? '+' : ''}${value.toFixed(2)}%`;

function GrowthText({
  value,
}: {
  value: number;
}) {
  return (
    <Text
      style={[
        styles.growthText,
        { color: growthColor(value) },
      ]}
    >
      {value > 0 ? '↑ ' : value < 0 ? '↓ ' : ''}
      {percentage(value)}
    </Text>
  );
}

export default function PricePrediction({
  property,
  token,
}: Props) {
  // This property's own price history (estimated, see price-history.ts), so every property gets its own forecast. The fixed sample list is only a fallback.
  const { listings } = useBuyer();
  const estimatedPrices = useMemo(
    () => (property && property.price > 0 ? estimatePriceHistory(property, listings) : DEMO_PRICES),
    [property, listings],
  );

  // The buyer can type their own price for the starting year in the Historical Price Summary. It is keyed by how many years back it is,
  // so it stays right when the duration changes. It lives only on this screen and never changes the listing.
  const [edits, setEdits] = useState<Record<number, number>>({});
  const [draft, setDraft] = useState<string | null>(null);
  const prices = useMemo(
    () => estimatedPrices.map((price, index) => edits[estimatedPrices.length - 1 - index] ?? price),
    [estimatedPrices, edits],
  );

  const [pastYears, setPastYears] = useState(10);
  const [futureYears, setFutureYears] = useState(10);

  const [data, setData] =
    useState<PricePredictionResponse | null>(null);

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [confirmText, setConfirmText] = useState<string | null>(null);
  const [showInfo, setShowInfo] = useState(false);

  const baseYear =
    data?.baseYear ?? new Date().getFullYear();

  const currentPrice =
    data?.currentPrice ??
    prices[prices.length - 1];

  // Historical data with annual growth

  const allHistorical = prices.map(
    (price, index) => ({
      year:
        baseYear -
        (prices.length - 1 - index),

      price,

      annualChange:
        index > 0
          ? growth(prices[index - 1], price)
          : null,
    }),
  );

  const historical = allHistorical.slice(
    -(pastYears + 1),
  );

  const firstHistorical = historical[0];

  const pastGrowth = growth(
    firstHistorical.price,
    currentPrice,
  );

  const pastAnnualGrowth =
    (Math.pow(
      currentPrice / firstHistorical.price,
      1 / pastYears,
    ) -
      1) *
    100;

  // Future predictions

  const predictions =
    data?.predictions.slice(0, futureYears) ?? [];

  const last = predictions[predictions.length - 1];

  const futureGrowth = last
    ? growth(currentPrice, last.predictedPrice)
    : 0;

  const futureAnnualGrowth =
    last && currentPrice > 0 &&
    last.predictedPrice > 0
      ? (Math.pow(
          last.predictedPrice / currentPrice,
          1 / predictions.length,
        ) -
          1) *
        100
      : null;

  // Generate forecast using existing API

  // Commits the typed price. Anything that is not a positive number goes back to the estimate. The forecast is cleared because it was built from the old prices.
  const commitStart = (text: string) => {
    const yearsBack = pastYears;
    const value = Math.round(Number(text.replace(/[^0-9.]/g, '')));
    const estimate = Math.round(estimatedPrices[estimatedPrices.length - 1 - yearsBack]);
    setDraft(null);
    setEdits(current => {
      const next = { ...current };
      if (Number.isFinite(value) && value > 0 && value !== estimate) next[yearsBack] = value;
      else delete next[yearsBack];
      return next;
    });
    setData(null);
  };

  const resetStart = () => {
    setDraft(null);
    setEdits(current => { const next = { ...current }; delete next[pastYears]; return next; });
    setData(null);
  };

  const generate = async (payWith = false) => {
    if (loading) return;

    setLoading(true);
    setError('');

    try {
      const result = await getPricePrediction(
        prices,
        10,
        token,
        payWith,
      );

      setData(result);
    } catch (err) {
      // The server asks before a paid forecast: show the question, and ask again with payWith when the buyer agrees.
      if (err instanceof ApiError && err.status === 428) {
        setConfirmText(err.message);
        return;
      }
      setError(
        err instanceof Error
          ? err.message
          : 'Unable to generate forecast.',
      );
    } finally {
      setLoading(false);
    }
  };

  // Combined historical and future graph

  const renderChart = () => {
    const historyValues = historical.map(
      item => item.price,
    );

    const futureValues = [
      currentPrice,
      ...predictions.map(p => p.predictedPrice),
    ];

    const lowerValues = [
      currentPrice,
      ...predictions.map(p => p.lower95),
    ];

    const upperValues = [
      currentPrice,
      ...predictions.map(p => p.upper95),
    ];

    const hasBounds =
      predictions.length > 0 &&
      lowerValues.every(
        v => v != null && Number.isFinite(v),
      ) &&
      upperValues.every(
        v => v != null && Number.isFinite(v),
      );

    const values = [
      ...historyValues,
      ...futureValues,
      ...lowerValues,
      ...upperValues,
    ].filter(
      (v): v is number =>
        typeof v === 'number' &&
        Number.isFinite(v),
    );

    const width = 360;
    const height = 230;

    const left = 44;
    const right = 18;
    const top = 20;
    const bottom = 35;

    const min = Math.min(0, ...values);
    const max = Math.max(...values) * 1.1;
    const range = max - min || 1;

    const totalSteps =
      pastYears + predictions.length;

    const x = (index: number) =>
      left +
      (index / totalSteps) *
        (width - left - right);

    const y = (value: number) =>
      top +
      ((max - value) / range) *
        (height - top - bottom);

    const historicalPoints = historyValues
      .map(
        (value, index) =>
          `${x(index)},${y(value)}`,
      )
      .join(' ');

    const futurePoints = futureValues
      .map(
        (value, index) =>
          `${x(pastYears + index)},${y(value)}`,
      )
      .join(' ');

    const lowerPoints = hasBounds
      ? lowerValues
          .map(
            (value, index) =>
              `${x(pastYears + index)},${y(value!)}`,
          )
          .join(' ')
      : '';

    const upperPoints = hasBounds
      ? upperValues
          .map(
            (value, index) =>
              `${x(pastYears + index)},${y(value!)}`,
          )
          .join(' ')
      : '';

    const bandPoints = hasBounds
      ? [
          ...upperValues.map(
            (value, index) =>
              `${x(pastYears + index)},${y(value!)}`,
          ),
          ...lowerValues
            .map(
              (value, index) =>
                `${x(pastYears + index)},${y(value!)}`,
            )
            .reverse(),
        ].join(' ')
      : '';

    return (
      <View style={styles.chart}>
        <Svg
          width="100%"
          height={230}
          viewBox={`0 0 ${width} ${height}`}
        >
          {[0, 1, 2, 3, 4].map(index => {
            const value =
              min + (range * index) / 4;

            return (
              <React.Fragment key={index}>
                <Line
                  x1={left}
                  y1={y(value)}
                  x2={width - right}
                  y2={y(value)}
                  stroke={COLORS.border}
                  strokeDasharray="4 4"
                />

                <SvgText
                  x={left - 7}
                  y={y(value) + 4}
                  fontSize={10}
                  textAnchor="end"
                  fill={COLORS.muted}
                >
                  {(value / 1000).toFixed(1)}k
                </SvgText>
              </React.Fragment>
            );
          })}

          {/* Prediction uncertainty band */}

          {hasBounds && (
            <Polygon
              points={bandPoints}
              fill={COLORS.gold}
              opacity={0.16}
            />
          )}

          {/* Historical price line */}

          <Polyline
            points={historicalPoints}
            fill="none"
            stroke={COLORS.blue}
            strokeWidth={2.8}
            strokeLinejoin="round"
          />

          {/* Future expected price line */}

          {predictions.length > 0 && (
            <Polyline
              points={futurePoints}
              fill="none"
              stroke={COLORS.gold}
              strokeWidth={3}
              strokeLinejoin="round"
            />
          )}

          {/* Lower estimate */}

          {hasBounds && (
            <Polyline
              points={lowerPoints}
              fill="none"
              stroke={COLORS.red}
              strokeWidth={2}
              strokeDasharray="5 3"
            />
          )}

          {/* Upper estimate */}

          {hasBounds && (
            <Polyline
              points={upperPoints}
              fill="none"
              stroke={COLORS.green}
              strokeWidth={2}
              strokeDasharray="5 3"
            />
          )}

          {/* Current year separator */}

          <Line
            x1={x(pastYears)}
            y1={top}
            x2={x(pastYears)}
            y2={height - bottom}
            stroke={COLORS.muted}
            strokeDasharray="4 4"
          />

          <Circle
            cx={x(pastYears)}
            cy={y(currentPrice)}
            r={4}
            fill={COLORS.teal}
            stroke={COLORS.white}
            strokeWidth={1.5}
          />

          {/* Price today */}

          <SvgText
            x={x(pastYears)}
            y={y(currentPrice) - 9}
            fontSize={10}
            fontWeight="700"
            textAnchor={predictions.length ? 'end' : 'middle'}
            fill={COLORS.teal}
          >
            {shortMoney(currentPrice)}
          </SvgText>

          {/* Future expected price at each forecast year (every year up to 5, else the final year) */}

          {predictions.map((point, index) => {
            const isLast = index === predictions.length - 1;
            if (predictions.length > 5 && !isLast) return null;
            const px = x(pastYears + index + 1);
            const py = y(point.predictedPrice);
            return (
              <React.Fragment key={'future-' + point.year}>
                <Circle
                  cx={px}
                  cy={py}
                  r={isLast ? 4 : 3}
                  fill={COLORS.gold}
                  stroke={COLORS.white}
                  strokeWidth={1.5}
                />
                <SvgText
                  x={px}
                  y={py - 9}
                  fontSize={isLast ? 10 : 9}
                  fontWeight="700"
                  textAnchor={isLast ? 'end' : 'middle'}
                  fill={COLORS.gold}
                >
                  {shortMoney(point.predictedPrice)}
                </SvgText>
              </React.Fragment>
            );
          })}

          <SvgText
            x={left}
            y={height - 10}
            fontSize={10}
            fill={COLORS.muted}
          >
            {firstHistorical.year}
          </SvgText>

          <SvgText
            x={x(pastYears)}
            y={height - 10}
            fontSize={10}
            textAnchor={
              predictions.length ? 'middle' : 'end'
            }
            fill={COLORS.muted}
          >
            {baseYear}
          </SvgText>

          {last && (
            <SvgText
              x={width - right}
              y={height - 10}
              fontSize={10}
              textAnchor="end"
              fill={COLORS.muted}
            >
              {last.year}
            </SvgText>
          )}
        </Svg>

        {/* Graph legend */}

        <View style={styles.legend}>
          <LegendItem
            color={COLORS.blue}
            label="Historical price"
          />

          {last && (
            <LegendItem
              color={COLORS.gold}
              label="Expected price"
            />
          )}

          {hasBounds && (
            <>
              <LegendItem
                color={COLORS.red}
                label="Lower estimate"
              />

              <LegendItem
                color={COLORS.green}
                label="Upper estimate"
              />
            </>
          )}
        </View>
      </View>
    );
  };

  return (
    <View style={styles.container}>
      {/* Header */}

      {/* Theme gradient (purple to pink), read while drawing so it follows light and dark mode. */}
      <View style={[styles.header, { backgroundColor: colors.fill, backgroundImage: gradients.primary }]}>
        <View style={styles.headerRow}>
          <Text style={[styles.aiLabel, { color: colors.gold }]}>
            AI-POWERED INSIGHTS
          </Text>

          <TouchableOpacity
            accessibilityRole="button"
            accessibilityLabel={t('About prediction uncertainty')}
            accessibilityState={{
              expanded: showInfo,
            }}
            onPress={() => setShowInfo(!showInfo)}
            style={styles.infoButton}
          >
            <Ionicons
              name="information-circle-outline"
              size={26}
              color={colors.gold}
            />
          </TouchableOpacity>
        </View>

        <Text style={styles.title}>
          Property Price Analysis
        </Text>

        <Text style={styles.subtitle}>
          Historical trends and future price
          estimates powered by Nixtla TimeGPT.
        </Text>

        <Text style={[styles.demoLabel, { color: colors.gold }]}>
          SAMPLE DATA • NOT VERIFIED MARKET PRICES
        </Text>
      </View>

      <View style={styles.content}>
        {/* Prediction information */}

        {/* The explanation opens as a popup over the page. */}
        <Modal visible={showInfo} transparent animationType="fade" onRequestClose={() => setShowInfo(false)}>
          <Pressable style={styles.popupBackdrop} onPress={() => setShowInfo(false)}>
            <Pressable accessibilityViewIsModal style={styles.popupCard} onPress={() => undefined}>
          <View style={styles.infoBox}>
            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
              <Text style={[styles.sectionTitle, { fontSize: 14, marginTop: 0, flex: 1 }]}>
                Understanding Price Predictions
              </Text>
              <Pressable accessibilityRole="button" accessibilityLabel={t('Close')} hitSlop={10} onPress={() => setShowInfo(false)} style={{ width: 28, height: 28, borderRadius: 14, alignItems: 'center', justifyContent: 'center', marginTop: -10, marginRight: -10 }}>
                <Ionicons name="close" size={18} color="#D63A3A" />
              </Pressable>
            </View>

            <Text style={styles.bodyText}>
              Historical prices are estimated from
              this property&apos;s asking price, area and
              location (compared with nearby listings)
              and typical growth for its type.
              They are not recorded sale prices.
            </Text>

            <Text style={styles.bodyText}>
              Expected Price: the model&apos;s central
              forecast.
            </Text>

            <Text style={styles.bodyText}>
              Lower and Upper Estimates: the
              boundaries of the 95% prediction
              interval.
            </Text>

            <Text style={styles.bodyText}>
              Actual prices can fall below or rise
              above these estimates. Sudden market
              crashes are not guaranteed to be
              predicted.
            </Text>

          </View>
            </Pressable>
          </Pressable>
        </Modal>

        {/* Historical duration */}

        <View style={styles.durationRow}>
          <View style={styles.durationItem}><Dropdown
            compact
            title="Historical Price"
            options={yearOptions()}
            value={String(pastYears)}
            onChange={value => setPastYears(Number(value))}
          /></View>

          {/* Future duration */}

          <View style={styles.durationItem}><Dropdown
            compact
            title="Future Forecast"
            options={yearOptions()}
            value={String(futureYears)}
            onChange={value => setFutureYears(Number(value))}
          /></View>
        </View>

        {/* Historical summary */}

        <Text style={styles.sectionTitle}>
          Historical Price Summary
        </Text>

        <View style={styles.statsRow}>
          <View style={styles.stat}>
            <Text style={styles.caption}>
              {t('Price in {year}', { year: firstHistorical.year })}
            </Text>

            <TextInput
              accessibilityLabel={t('Price in {year}, editable', { year: firstHistorical.year })}
              keyboardType="numeric"
              value={draft ?? money(firstHistorical.price)}
              onFocus={() => setDraft(String(Math.round(firstHistorical.price)))}
              onChangeText={text => setDraft(text.replace(/[^0-9.]/g, ''))}
              onBlur={() => commitStart(draft ?? String(Math.round(firstHistorical.price)))}
              onSubmitEditing={() => commitStart(draft ?? String(Math.round(firstHistorical.price)))}
              style={[styles.statValue, { padding: 0 }]}
            />

            {edits[pastYears] !== undefined && (
              <Text style={styles.caption}>
                {'Edited · '}
                <Text onPress={resetStart} accessibilityRole="button" style={{ color: COLORS.green, fontWeight: '700' }}>Reset</Text>
              </Text>
            )}
          </View>

          <View style={styles.stat}>
            <Text style={styles.caption}>
              Current Price
            </Text>

            <Text style={styles.statValue}>
              {money(currentPrice)}
            </Text>
          </View>
        </View>

        <View style={styles.statsRow}>
          <View style={styles.stat}>
            <Text style={styles.caption}>
              {t('Past {years}-Year Growth', { years: pastYears })}
            </Text>

            <GrowthText value={pastGrowth} />
          </View>

          <View style={styles.stat}>
            <Text style={styles.caption}>
              Annualized Growth
            </Text>

            <GrowthText value={pastAnnualGrowth} />
          </View>
        </View>

        {/* Forecast generation */}

        <CoinConfirm
          message={confirmText}
          onCancel={() => setConfirmText(null)}
          onConfirm={() => { setConfirmText(null); void generate(true); }}
        />
        <TouchableOpacity
          onPress={() => void generate()}
          disabled={loading}
          style={[
            styles.button,
            { backgroundColor: colors.fill, backgroundImage: gradients.primary },
            loading && { opacity: 0.5 },
          ]}
        >
          <Text style={styles.buttonText}>
            {data
              ? 'Regenerate AI Forecast'
              : 'Generate AI Prediction'}
          </Text>
        </TouchableOpacity>

        {loading && (
          <View style={styles.loading}>
            <ActivityIndicator
              size="large"
              color={colors.green}
            />

            <Text style={styles.caption}>
              Generating AI price forecast...
            </Text>
          </View>
        )}

        {!!error && (
          <View style={styles.errorBox}>
            <Text style={styles.errorText}>
              {error}
            </Text>

            <TouchableOpacity
              onPress={() => void generate()}
              disabled={loading}
            >
              <Text style={styles.retry}>
                Try Again
              </Text>
            </TouchableOpacity>
          </View>
        )}

        {/* Future forecast summary */}

        {last && (
          <>
            <Text style={styles.sectionTitle}>
              Future Price Summary
            </Text>

            <View style={styles.statsRow}>
              <View style={styles.stat}>
                <Text style={styles.caption}>
                  Expected Price ({last.year})
                </Text>

                <Text style={styles.statValue}>
                  {money(last.predictedPrice)}
                </Text>
              </View>

              <View style={styles.stat}>
                <Text style={styles.caption}>
                  Total Price Change
                </Text>

                <GrowthText value={futureGrowth} />
              </View>
            </View>

            <View style={styles.stat}>
              <Text style={styles.caption}>
                Future Annualized Growth
              </Text>

              {futureAnnualGrowth !== null ? (
                <GrowthText
                  value={futureAnnualGrowth}
                />
              ) : (
                <Text style={styles.caption}>
                  Not available
                </Text>
              )}
            </View>
          </>
        )}

        {/* Combined chart */}

        <Text style={styles.sectionTitle}>
          Historical & Future Price Trends
        </Text>

        {renderChart()}

        {/* Lower and upper estimates */}

        {last && (
          <View style={styles.rangeBox}>
            <Text style={styles.sectionTitle}>
              Price Estimates ({last.year})
            </Text>

            <EstimateRow
              label="Lower Estimate"
              price={last.lower95}
              currentPrice={currentPrice}
            />

            <EstimateRow
              label="Expected Price"
              price={last.predictedPrice}
              currentPrice={currentPrice}
            />

            <EstimateRow
              label="Upper Estimate"
              price={last.upper95}
              currentPrice={currentPrice}
            />

            <Text style={styles.caption}>
              95% Prediction Interval
            </Text>

            <Text style={styles.rangeValue}>
              {money(last.lower95)} –{' '}
              {money(last.upper95)}
            </Text>

            <Text style={styles.caption}>
              80% Prediction Interval
            </Text>

            <Text style={styles.rangeValue}>
              {money(last.lower80)} –{' '}
              {money(last.upper80)}
            </Text>
          </View>
        )}

        {/* Historical data table */}

        <Text style={styles.sectionTitle}>
          Year-wise Historical Prices
        </Text>

        <View style={styles.table}>
          <View style={styles.tableHeader}>
            <Text style={styles.yearCell}>
              Year
            </Text>

            <Text style={styles.priceCell}>
              Price
            </Text>

            <Text style={styles.changeCell}>
              Annual Change
            </Text>
          </View>

          {historical.map((item, index) => (
            <View
              key={item.year}
              style={[
                styles.tableRow,
                index % 2 === 0 &&
                  styles.alternateRow,
              ]}
            >
              <Text style={styles.yearCell}>
                {item.year}
              </Text>

              <Text style={styles.priceCell}>
                {money(item.price)}
              </Text>

              <View style={styles.changeCell}>
                {item.annualChange !== null ? (
                  <GrowthText
                    value={item.annualChange}
                  />
                ) : (
                  <Text style={styles.caption}>
                    —
                  </Text>
                )}
              </View>
            </View>
          ))}
        </View>

        {/* Year-wise future forecast table */}

        {last && (
          <>
            <Text style={styles.sectionTitle}>
              Year-wise Future Forecast
            </Text>

            <ScrollView horizontal showsHorizontalScrollIndicator={false}>
              <View style={[styles.table, styles.forecastTable]}>
                <View style={styles.tableHeader}>
                  <Text style={styles.fYear}>Year</Text>
                  <Text style={styles.fPrice}>Expected Price</Text>
                  <Text style={styles.fPrice}>Lower Estimate</Text>
                  <Text style={styles.fPrice}>Upper Estimate</Text>
                  <Text style={styles.fChange}>Year-on-Year Change</Text>
                </View>

                {predictions.map((point, index) => {
                  const previousPrice =
                    index === 0
                      ? currentPrice
                      : predictions[index - 1].predictedPrice;

                  return (
                    <View
                      key={point.year}
                      style={[
                        styles.tableRow,
                        index % 2 === 0 && styles.alternateRow,
                      ]}
                    >
                      <Text style={styles.fYear}>{point.year}</Text>
                      <Text style={styles.fPrice}>
                        {money(point.predictedPrice)}
                      </Text>
                      <Text style={styles.fPrice}>
                        {money(point.lower95)}
                      </Text>
                      <Text style={styles.fPrice}>
                        {money(point.upper95)}
                      </Text>
                      <View style={styles.fChange}>
                        <GrowthText
                          value={growth(
                            previousPrice,
                            point.predictedPrice,
                          )}
                        />
                      </View>
                    </View>
                  );
                })}
              </View>
            </ScrollView>
          </>
        )}

        {/* Disclaimer */}

        {data && (
        <View style={styles.disclaimerBox}>
          <Ionicons
            name="information-circle-outline"
            size={20}
            color={COLORS.muted}
          />

          <Text style={styles.disclaimer}>
            Note : This forecast is an approximate
            estimate from an AI model using sample
            data. It is not an exact price,
            valuation, advice or guarantee. Actual
            prices may be higher or lower.
          </Text>
        </View>
        )}
      </View>
    </View>
  );
}

function LegendItem({
  color,
  label,
}: {
  color: string;
  label: string;
}) {
  return (
    <View style={styles.legendItem}>
      <View
        style={[
          styles.legendDot,
          { backgroundColor: color },
        ]}
      />

      <Text style={styles.caption}>
        {label}
      </Text>
    </View>
  );
}

function EstimateRow({
  label,
  price,
  currentPrice,
}: {
  label: string;
  price: number | null | undefined;
  currentPrice: number;
}) {
  return (
    <View style={styles.estimateRow}>
      <View style={{ flex: 1 }}>
        <Text style={styles.bodyText}>
          {label}
        </Text>

        <Text style={styles.estimateValue}>
          {money(price)}
        </Text>
      </View>

      {price != null && (
        <GrowthText
          value={growth(currentPrice, price)}
        />
      )}
    </View>
  );
}

const styles = themed(() => StyleSheet.create({
  container: {
    backgroundColor: COLORS.background,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: COLORS.border,
    overflow: 'hidden',
    marginVertical: 16,
  },

  // One even rhythm: every line in the header sits 8px below the one above it.
  header: {
    backgroundColor: COLORS.fill,
    paddingHorizontal: 18,
    paddingVertical: 16,
    gap: 8,
  },

  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },

  aiLabel: {
    color: COLORS.gold,
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 1.2,
  },

  // A 44px tap area around the icon, pulled back with negative margin so the icon still lines up with the label.
  infoButton: {
    padding: 9,
    margin: -9,
  },

  popupBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.5)',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 20,
  },

  popupCard: {
    width: '100%',
    maxWidth: 420,
    maxHeight: '85%',
  },

  title: {
    color: COLORS.white,
    fontSize: 22,
    fontWeight: '700',
    lineHeight: 28,
  },

  subtitle: {
    color: 'rgba(255,255,255,0.86)',
    fontSize: 13,
    lineHeight: 20,
  },

  demoLabel: {
    color: COLORS.gold,
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 0.6,
  },

  content: {
    padding: 14,
  },

  sectionTitle: {
    color: COLORS.navy,
    fontSize: 16,
    fontWeight: '700',
    marginTop: 16,
    marginBottom: 12,
  },

  options: {
    flexDirection: 'row',
    gap: 8,
    marginBottom: 12,
  },

  option: {
    flex: 1,
    minHeight: 44,
    justifyContent: 'center',
    alignItems: 'center',
    borderRadius: 8,
    borderWidth: 1,
    borderColor: COLORS.border,
  },

  selectedOption: {
    backgroundColor: COLORS.fill,
    borderColor: COLORS.fill,
  },

  optionText: {
    color: COLORS.navy,
    fontSize: 13,
    fontWeight: '600',
  },

  selectedOptionText: {
    color: COLORS.white,
  },

  button: {
    backgroundColor: COLORS.fill,
    borderRadius: 10,
    padding: 15,
    alignItems: 'center',
    marginVertical: 14,
  },

  buttonText: {
    color: COLORS.white,
    fontSize: 14,
    fontWeight: '700',
  },

  loading: {
    alignItems: 'center',
    padding: 24,
    gap: 10,
  },

  caption: {
    color: COLORS.muted,
    fontSize: 12,
    lineHeight: 18,
  },

  bodyText: {
    color: COLORS.text,
    fontSize: 13,
    lineHeight: 20,
    marginBottom: 6,
  },

  statsRow: {
    flexDirection: 'row',
    gap: 10,
    marginBottom: 10,
  },

  stat: {
    flex: 1,
    minWidth: 0,
    padding: 12,
    backgroundColor: COLORS.background,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: COLORS.border,
  },

  statValue: {
    color: COLORS.navy,
    fontSize: 17,
    fontWeight: '700',
    marginTop: 6,
  },

  growthText: {
    fontSize: 13,
    fontWeight: '700',
    marginTop: 4,
  },

  chart: {
    paddingVertical: 8,
  },

  legend: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
    marginTop: 8,
  },

  legendItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    width: '46%',
  },

  legendDot: {
    width: 10,
    height: 10,
    borderRadius: 5,
  },

  rangeBox: {
    backgroundColor: COLORS.background,
    borderRadius: 12,
    padding: 12,
    borderWidth: 1,
    borderColor: COLORS.border,
    marginVertical: 12,
  },

  rangeValue: {
    color: COLORS.navy,
    fontSize: 14,
    fontWeight: '700',
    marginTop: 4,
    marginBottom: 12,
  },

  estimateRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
    marginBottom: 8,
  },

  estimate: {
    flex: 1,
    minWidth: 0,
  },

  estimateValue: {
    color: COLORS.navy,
    fontSize: 14,
    fontWeight: '700',
    marginTop: 4,
  },

  table: {
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 10,
    overflow: 'hidden',
  },

  tableHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.soft,
    padding: 10,
  },

  tableRow: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 10,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
  },

  alternateRow: {
    backgroundColor: COLORS.background,
  },

  yearCell: {
    flex: 0.7,
    color: COLORS.text,
    fontSize: 12,
    fontWeight: '600',
  },

  priceCell: {
    flex: 1.2,
    color: COLORS.text,
    fontSize: 12,
    fontWeight: '600',
  },

  changeCell: {
    flex: 1.2,
    color: COLORS.text,
    fontSize: 11,
    textAlign: 'right',
    alignItems: 'flex-end',
  },

  durationRow: {
    flexDirection: 'row',
    gap: 12,
  },
  durationItem: {
    flex: 1,
    minWidth: 0,
  },

  forecastTable: {
    minWidth: 560,
  },

  fYear: {
    width: 56,
    color: COLORS.text,
    fontSize: 12,
    fontWeight: '600',
  },

  fPrice: {
    width: 116,
    color: COLORS.text,
    fontSize: 12,
    fontWeight: '600',
  },

  fChange: {
    width: 116,
    color: COLORS.text,
    fontSize: 12,
    fontWeight: '600',
    alignItems: 'flex-start',
  },

  forecastCard: {
    padding: 14,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: COLORS.border,
    backgroundColor: COLORS.background,
    marginBottom: 12,
  },

  cardHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 8,
    marginBottom: 8,
  },

  yearTitle: {
    color: COLORS.navy,
    fontSize: 17,
    fontWeight: '700',
  },

  expectedPrice: {
    color: COLORS.navy,
    fontSize: 22,
    fontWeight: '700',
    marginTop: 4,
  },

  cardDivider: {
    height: 1,
    backgroundColor: COLORS.border,
    marginVertical: 12,
  },

  infoBox: {
    padding: 12,
    borderRadius: 10,
    backgroundColor: colors.sage,
    borderWidth: 1,
    borderColor: colors.line,
  },

  errorBox: {
    padding: 12,
    backgroundColor: colors.dangerSoft,
    borderRadius: 8,
  },

  errorText: {
    color: COLORS.red,
    fontSize: 13,
  },

  retry: {
    color: COLORS.navy,
    fontWeight: '700',
    marginTop: 10,
  },

  disclaimerBox: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
    padding: 12,
    marginTop: 16,
    backgroundColor: COLORS.background,
    borderRadius: 8,
  },

  disclaimer: {
    flex: 1,
    color: COLORS.muted,
    fontSize: 11,
    lineHeight: 17,
  },
}));
