import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Keyboard,
  Modal,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
  type KeyboardEvent,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';
import { KeyboardAvoidingView } from '@/utils/keyboardController';

import { LimitModal } from '@/components/LimitModal';
import { authService } from '@/services/auth.service';
import {
  consumeBillQuota,
  getBillQuota,
  refundBillQuota,
  type BillQuota,
} from '@/services/chat.service';
import {
  billChatImageFilename,
  calcBillTotal,
  createBillChatMedia,
  formatBillAmount,
  type BillFormValues,
} from '@/utils/billPdf';
import { captureRef } from '@/utils/captureView';

type Props = {
  visible: boolean;
  onClose: () => void;
  /** Chat partner name — prefilled into To name */
  toName?: string;
  /** After PDF is created, send it in the current chat like other media */
  onSendInChat?: (payload: { uri: string; filename: string; mimeType: string }) => void | Promise<void>;
};

type Step = 'form' | 'preview';

function todayIsoDate() {
  const d = new Date();
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}

function profileAddress(user: any): string {
  const details = user?.locationDetails;
  const parts = [
    details?.address,
    details?.city || user?.location,
    details?.state,
    details?.pincode,
  ].filter(Boolean);
  if (parts.length) return parts.join(', ');
  return String(user?.location || '').trim();
}

const emptyForm = (toName = ''): BillFormValues => ({
  invoiceNo: '',
  date: todayIsoDate(),
  fromName: '',
  fromAddress: '',
  toName,
  toAddress: '',
  jobDescription: '',
  quantity: '1',
  amountRate: '',
});

export function BillFormModal({ visible, onClose, toName = '', onSendInChat }: Props) {
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const [form, setForm] = useState<BillFormValues>(() => emptyForm(toName));
  const [step, setStep] = useState<Step>('form');
  const [sending, setSending] = useState(false);
  const [sendError, setSendError] = useState('');
  const [loadingProfile, setLoadingProfile] = useState(false);
  const [billQuota, setBillQuota] = useState<BillQuota | null>(null);
  const [showLimitModal, setShowLimitModal] = useState(false);
  const [keyboardHeight, setKeyboardHeight] = useState(0);
  const scrollRef = useRef<ScrollView>(null);
  const invoiceRef = useRef<View>(null);

  useEffect(() => {
    if (!visible) {
      setKeyboardHeight(0);
      return;
    }

    const showEvent = Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow';
    const hideEvent = Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide';
    const onShow = (event: KeyboardEvent) => {
      setKeyboardHeight(event.endCoordinates?.height || 0);
    };
    const onHide = () => setKeyboardHeight(0);
    const showSub = Keyboard.addListener(showEvent, onShow);
    const hideSub = Keyboard.addListener(hideEvent, onHide);
    return () => {
      showSub.remove();
      hideSub.remove();
    };
  }, [visible]);

  /** Scroll lower fields above the sticky footer + keyboard. */
  const scrollLowerFieldIntoView = () => {
    requestAnimationFrame(() => {
      setTimeout(() => {
        scrollRef.current?.scrollToEnd({ animated: true });
      }, Platform.OS === 'ios' ? 80 : 140);
    });
  };

  useEffect(() => {
    if (!visible) return;

    let active = true;
    setStep('form');
    setSendError('');
    setSending(false);
    setShowLimitModal(false);
    setLoadingProfile(true);

    (async () => {
      const base = emptyForm(toName);
      try {
        const user = await authService.getProfile();
        if (!active) return;
        setForm({
          ...base,
          fromName: String(user?.name || '').trim(),
          fromAddress: profileAddress(user),
          toName: toName || base.toName,
        });
      } catch {
        if (active) setForm(base);
      }

      try {
        const quota = await getBillQuota();
        if (active) setBillQuota(quota);
      } catch {
        /* quota helpers already fall back locally */
      } finally {
        if (active) setLoadingProfile(false);
      }
    })();

    return () => {
      active = false;
    };
  }, [visible, toName]);

  const billLimitReached =
    !!billQuota && !billQuota.isSubscribed && billQuota.allowed === false;

  const pdfLabels = useMemo(
    () => ({
      invoiceTitle: t('chat.billInvoiceTitle'),
      originalForRecipient: t('chat.billOriginalForRecipient'),
      invoiceNo: t('chat.billInvoiceNo'),
      date: t('chat.billDate'),
      buyer: t('chat.billBuyer'),
      siNo: t('chat.billSiNo'),
      description: t('chat.billDescription'),
      quantity: t('chat.billQuantity'),
      rate: t('chat.billRate'),
      amount: t('chat.billAmount'),
      total: t('chat.billTotal'),
      jobDescription: t('chat.billJobDescription'),
      eoe: t('chat.billEoe'),
      forLabel: t('chat.billFor'),
      authorisedSignatory: t('chat.billAuthorisedSignatory'),
    }),
    [t]
  );

  const total = calcBillTotal(form);
  const totalDisplay = total > 0 ? formatBillAmount(total) : '—';
  const rateDisplay = form.amountRate.trim()
    ? formatBillAmount(Number(form.amountRate) || 0)
    : '—';

  const update = (key: keyof BillFormValues, value: string) => {
    setForm((prev) => ({ ...prev, [key]: value }));
  };

  const isComplete = () =>
    !!(
      form.invoiceNo.trim() &&
      form.date.trim() &&
      form.fromName.trim() &&
      form.fromAddress.trim() &&
      form.toName.trim() &&
      form.toAddress.trim() &&
      form.jobDescription.trim() &&
      form.quantity.trim() &&
      form.amountRate.trim()
    );

  const handleCreate = () => {
    if (billLimitReached) {
      setShowLimitModal(true);
      return;
    }
    if (!isComplete()) {
      Alert.alert(t('common.error'), t('chat.billRequired'));
      return;
    }
    setStep('preview');
  };

  const handleSendInChat = async () => {
    if (!onSendInChat) return;
    if (billLimitReached) {
      setShowLimitModal(true);
      return;
    }
    if (!isComplete()) {
      Alert.alert(t('common.error'), t('chat.billRequired'));
      return;
    }

    setSending(true);
    setSendError('');
    let reserved = false;
    try {
      try {
        const quota = await consumeBillQuota();
        setBillQuota(quota);
        reserved = !quota.isSubscribed;
      } catch (error: any) {
        const data = error?.response?.data;
        if (data?.code === 'BILL_LIMIT_REACHED' || error?.response?.status === 403) {
          if (data && typeof data.used === 'number') {
            setBillQuota({
              isSubscribed: !!data.isSubscribed,
              used: data.used,
              limit: data.limit ?? null,
              remaining: data.remaining ?? 0,
              allowed: false,
            });
          }
          setShowLimitModal(true);
          return;
        }
        throw error;
      }

      // Production chat upload only accepts image/audio — never send PDF.
      // Native: capture the on-screen invoice as PNG (SVG uploads render blank in chat).
      // Web: draw a PNG on canvas.
      let file: { uri: string; filename: string; mimeType: string };
      if (Platform.OS === 'web') {
        file = await createBillChatMedia(form, pdfLabels);
      } else {
        if (!invoiceRef.current) throw new Error('PDF_UNAVAILABLE');
        // Let layout settle before snapshot.
        await new Promise((r) => setTimeout(r, 50));
        const uri = await captureRef(invoiceRef, {
          format: 'png',
          quality: 1,
          result: 'tmpfile',
        });
        if (!uri) throw new Error('PDF_UNAVAILABLE');
        file = {
          uri,
          filename: billChatImageFilename(form),
          mimeType: 'image/png',
        };
      }
      await onSendInChat(file);
      onClose();
    } catch (error: any) {
      if (reserved) {
        try {
          const refunded = await refundBillQuota();
          setBillQuota(refunded);
        } catch {
          /* ignore refund errors */
        }
      }
      const code = String(error?.message || '');
      const message =
        code === 'PDF_UNAVAILABLE'
          ? t('chat.billPdfUnavailable')
          : code && code !== 'SEND_FAILED'
            ? code
            : t('chat.billSendFailed');
      setSendError(message);
      if (Platform.OS !== 'web') {
        Alert.alert(t('common.error'), message);
      }
    } finally {
      setSending(false);
    }
  };

  const footerPad = Math.max(insets.bottom, 12);
  const keyboardOpen = keyboardHeight > 0;

  return (
    <Modal visible={visible} animationType="slide" presentationStyle="pageSheet" onRequestClose={onClose}>
      <KeyboardAvoidingView
        style={styles.flex}
        behavior="padding"
        keyboardVerticalOffset={Platform.OS === 'ios' ? 8 : 0}
      >
        <View style={[styles.header, { paddingTop: Math.max(insets.top, 12) }]}>
          <TouchableOpacity
            onPress={() => {
              if (step === 'preview') {
                setStep('form');
                return;
              }
              onClose();
            }}
            hitSlop={12}
            accessibilityRole="button"
          >
            <Ionicons name={step === 'preview' ? 'arrow-back' : 'close'} size={24} color="#182238" />
          </TouchableOpacity>
          <View style={styles.headerTitleWrap}>
            <Text style={styles.headerTitle}>
              {step === 'preview' ? t('chat.billPreviewTitle') : t('chat.billTitle')}
            </Text>
            {billQuota && !billQuota.isSubscribed && billQuota.limit != null ? (
              <Text style={styles.quotaText}>
                {t('chat.billQuotaUsed', {
                  used: billQuota.used,
                  limit: billQuota.limit,
                })}
              </Text>
            ) : null}
          </View>
          <View style={{ width: 24 }} />
        </View>

        {loadingProfile ? (
          <View style={styles.loadingWrap}>
            <ActivityIndicator color="#FF9500" />
          </View>
        ) : (
          <>
          <ScrollView
            ref={scrollRef}
            style={styles.flex}
            contentContainerStyle={[
              styles.content,
              { paddingBottom: keyboardOpen ? 32 : 16 },
            ]}
            keyboardShouldPersistTaps="handled"
            keyboardDismissMode="interactive"
            automaticallyAdjustKeyboardInsets
            showsVerticalScrollIndicator={false}
          >
            {step === 'form' ? (
              <>
                {billQuota && !billQuota.isSubscribed && billQuota.remaining != null ? (
                  <View style={[styles.quotaBanner, billLimitReached && styles.quotaBannerLocked]}>
                    <Ionicons
                      name={billLimitReached ? 'lock-closed' : 'document-text-outline'}
                      size={16}
                      color={billLimitReached ? '#B42318' : '#B54708'}
                    />
                    <Text
                      style={[styles.quotaBannerText, billLimitReached && styles.quotaBannerTextLocked]}
                    >
                      {billLimitReached
                        ? t('chat.billLimitReachedHint')
                        : t('chat.billQuotaRemaining', {
                            remaining: billQuota.remaining,
                            limit: billQuota.limit,
                          })}
                    </Text>
                  </View>
                ) : null}

                <Text style={styles.hint}>{t('chat.billHint')}</Text>

                <View style={styles.row}>
                  <View style={styles.half}>
                    <Field label={t('chat.billInvoiceNo')}>
                      <TextInput
                        style={styles.input}
                        value={form.invoiceNo}
                        onChangeText={(v) => update('invoiceNo', v)}
                        placeholder="001"
                        placeholderTextColor="#98A2B3"
                      />
                    </Field>
                  </View>
                  <View style={styles.half}>
                    <Field label={t('chat.billDate')}>
                      <TextInput
                        style={styles.input}
                        value={form.date}
                        onChangeText={(v) => update('date', v)}
                        placeholder="YYYY-MM-DD"
                        placeholderTextColor="#98A2B3"
                      />
                    </Field>
                  </View>
                </View>

                <Text style={styles.sectionTitle}>{t('chat.billFromSection')}</Text>
                <Field label={t('chat.billFromName')}>
                  <TextInput
                    style={styles.input}
                    value={form.fromName}
                    onChangeText={(v) => update('fromName', v)}
                    placeholder={t('chat.billFromNamePlaceholder')}
                    placeholderTextColor="#98A2B3"
                  />
                </Field>
                <Field label={t('chat.billFromAddress')}>
                  <TextInput
                    style={[styles.input, styles.multiline]}
                    value={form.fromAddress}
                    onChangeText={(v) => update('fromAddress', v)}
                    placeholder={t('chat.billFromAddressPlaceholder')}
                    placeholderTextColor="#98A2B3"
                    multiline
                    onFocus={scrollLowerFieldIntoView}
                  />
                </Field>

                <Text style={styles.sectionTitle}>{t('chat.billToSection')}</Text>
                <Field label={t('chat.billToName')}>
                  <TextInput
                    style={styles.input}
                    value={form.toName}
                    onChangeText={(v) => update('toName', v)}
                    placeholder={t('chat.billToNamePlaceholder')}
                    placeholderTextColor="#98A2B3"
                    onFocus={scrollLowerFieldIntoView}
                  />
                </Field>
                <Field label={t('chat.billToAddress')}>
                  <TextInput
                    style={[styles.input, styles.multiline]}
                    value={form.toAddress}
                    onChangeText={(v) => update('toAddress', v)}
                    placeholder={t('chat.billToAddressPlaceholder')}
                    placeholderTextColor="#98A2B3"
                    multiline
                    onFocus={scrollLowerFieldIntoView}
                  />
                </Field>

                <Text style={styles.sectionTitle}>{t('chat.billItemsSection')}</Text>
                <Field label={t('chat.billJobDescription')}>
                  <TextInput
                    style={[styles.input, styles.multiline]}
                    value={form.jobDescription}
                    onChangeText={(v) => update('jobDescription', v)}
                    placeholder={t('chat.billJobPlaceholder')}
                    placeholderTextColor="#98A2B3"
                    multiline
                    onFocus={scrollLowerFieldIntoView}
                  />
                </Field>

                <View style={styles.row}>
                  <View style={styles.half}>
                    <Field label={t('chat.billQuantity')}>
                      <TextInput
                        style={styles.input}
                        value={form.quantity}
                        onChangeText={(v) => update('quantity', v.replace(/[^0-9.]/g, '').slice(0, 8))}
                        placeholder="1"
                        placeholderTextColor="#98A2B3"
                        keyboardType="decimal-pad"
                        onFocus={scrollLowerFieldIntoView}
                      />
                    </Field>
                  </View>
                  <View style={styles.half}>
                    <Field label={t('chat.billAmountRate')}>
                      <TextInput
                        style={styles.input}
                        value={form.amountRate}
                        onChangeText={(v) => update('amountRate', v.replace(/[^0-9.]/g, '').slice(0, 10))}
                        placeholder="500"
                        placeholderTextColor="#98A2B3"
                        keyboardType="decimal-pad"
                        onFocus={scrollLowerFieldIntoView}
                      />
                    </Field>
                  </View>
                </View>
              </>
            ) : (
              <>
                {/* Invoice-style preview only — buttons stay outside this card.
                    collapsable={false} is required for Android view-shot capture. */}
                <View ref={invoiceRef} collapsable={false} style={styles.invoice}>
                  <Text style={styles.invoiceTitle}>{t('chat.billInvoiceTitle')}</Text>
                  <Text style={styles.invoiceSub}>{t('chat.billOriginalForRecipient')}</Text>

                  <View style={styles.topGrid}>
                    <View style={styles.sellerBox}>
                      <Text style={styles.sellerName}>{form.fromName}</Text>
                      <Text style={styles.sellerAddress}>{form.fromAddress}</Text>
                    </View>
                    <View style={styles.metaBox}>
                      <View style={styles.metaCell}>
                        <Text style={styles.metaLabel}>{t('chat.billInvoiceNo')}</Text>
                        <Text style={styles.metaValue}>{form.invoiceNo}</Text>
                      </View>
                      <View style={[styles.metaCell, styles.metaCellBorder]}>
                        <Text style={styles.metaLabel}>{t('chat.billDate')}</Text>
                        <Text style={styles.metaValue}>{form.date}</Text>
                      </View>
                    </View>
                  </View>

                  <View style={styles.buyerBox}>
                    <Text style={styles.buyerLabel}>{t('chat.billBuyer')}</Text>
                    <Text style={styles.buyerName}>{form.toName}</Text>
                    <Text style={styles.buyerAddress}>{form.toAddress}</Text>
                  </View>

                  <View style={styles.table}>
                    <View style={styles.tableHead}>
                      <Text style={[styles.th, styles.colSi]}>{t('chat.billSiNo')}</Text>
                      <Text style={[styles.th, styles.colDesc]}>{t('chat.billDescription')}</Text>
                      <Text style={[styles.th, styles.colQty]}>{t('chat.billQuantity')}</Text>
                      <Text style={[styles.th, styles.colRate]}>{t('chat.billRate')}</Text>
                      <Text style={[styles.th, styles.colAmt]}>{t('chat.billAmount')}</Text>
                    </View>
                    <View style={styles.tableRow}>
                      <Text style={[styles.td, styles.colSi]}>1</Text>
                      <Text style={[styles.td, styles.colDesc]}>{form.jobDescription}</Text>
                      <Text style={[styles.td, styles.colQty]}>{form.quantity}</Text>
                      <Text style={[styles.td, styles.colRate]}>{rateDisplay}</Text>
                      <Text style={[styles.td, styles.colAmt]}>{totalDisplay}</Text>
                    </View>
                    <View style={[styles.tableRow, styles.tableTotal]}>
                      <Text style={[styles.td, styles.colDesc, { flex: 1.8, fontWeight: '700' }]}>
                        {t('chat.billTotal')}
                      </Text>
                      <Text style={[styles.td, styles.colQty, { fontWeight: '700' }]}>{form.quantity}</Text>
                      <Text style={[styles.td, styles.colRate]} />
                      <Text style={[styles.td, styles.colAmt, { fontWeight: '700' }]}>{totalDisplay}</Text>
                    </View>
                  </View>

                  <View style={styles.signRow}>
                    <Text style={styles.eoe}>{t('chat.billEoe')}</Text>
                    <View style={styles.signBox}>
                      <Text style={styles.signFor}>
                        {t('chat.billFor')} {form.fromName}
                      </Text>
                      <Text style={styles.signLabel}>{t('chat.billAuthorisedSignatory')}</Text>
                    </View>
                  </View>
                </View>

                {sendError ? <Text style={styles.sendError}>{sendError}</Text> : null}
              </>
            )}
          </ScrollView>

          <View style={[styles.footer, { paddingBottom: keyboardOpen ? 12 : footerPad }]}>
            {step === 'form' ? (
              <TouchableOpacity
                style={[styles.primaryBtn, styles.footerBtn, billLimitReached && styles.primaryBtnDisabled]}
                onPress={handleCreate}
                activeOpacity={0.85}
              >
                <Text style={styles.primaryBtnText}>
                  {billLimitReached ? t('chat.billUpgradeCta') : t('chat.billCreate')}
                </Text>
              </TouchableOpacity>
            ) : (
              <>
                <TouchableOpacity
                  style={[styles.editBtn, styles.footerBtn]}
                  onPress={() => setStep('form')}
                  activeOpacity={0.85}
                  disabled={sending}
                >
                  <Text style={styles.editBtnText}>{t('chat.billEdit')}</Text>
                </TouchableOpacity>
                {onSendInChat ? (
                  <TouchableOpacity
                    style={[styles.primaryBtn, styles.footerBtn, sending && styles.primaryBtnDisabled]}
                    onPress={() => void handleSendInChat()}
                    disabled={sending}
                    activeOpacity={0.85}
                  >
                    {sending ? (
                      <ActivityIndicator color="#fff" />
                    ) : (
                      <Text style={styles.primaryBtnText}>{t('chat.billSendInChat')}</Text>
                    )}
                  </TouchableOpacity>
                ) : null}
              </>
            )}
          </View>
          </>
        )}
      </KeyboardAvoidingView>

      <LimitModal
        visible={showLimitModal}
        onClose={() => setShowLimitModal(false)}
        title={t('chat.billLimitTitle')}
        message={t('chat.billLimitMessage', {
          limit: billQuota?.limit ?? 20,
        })}
        icon="document-text-outline"
      />
    </Modal>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <View style={styles.field}>
      <Text style={styles.label}>{label}</Text>
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, backgroundColor: '#fff' },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingBottom: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#F0F0F0',
  },
  headerTitleWrap: {
    flex: 1,
    alignItems: 'center',
    paddingHorizontal: 8,
  },
  headerTitle: {
    fontSize: 18,
    fontWeight: '700',
    color: '#182238',
    textAlign: 'center',
  },
  quotaText: {
    marginTop: 2,
    fontSize: 12,
    fontWeight: '600',
    color: '#B54708',
  },
  loadingWrap: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  content: {
    padding: 16,
  },
  quotaBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#FFFAEB',
    borderWidth: 1,
    borderColor: '#FEDF89',
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    marginBottom: 12,
  },
  quotaBannerLocked: {
    backgroundColor: '#FEF3F2',
    borderColor: '#FECDCA',
  },
  quotaBannerText: {
    flex: 1,
    fontSize: 13,
    fontWeight: '600',
    color: '#B54708',
    lineHeight: 18,
  },
  quotaBannerTextLocked: {
    color: '#B42318',
  },
  hint: {
    fontSize: 13,
    color: '#667085',
    marginBottom: 14,
    lineHeight: 18,
  },
  sectionTitle: {
    fontSize: 14,
    fontWeight: '700',
    color: '#182238',
    marginTop: 6,
    marginBottom: 10,
  },
  field: {
    marginBottom: 12,
  },
  label: {
    fontSize: 12,
    fontWeight: '600',
    color: '#475467',
    marginBottom: 5,
  },
  input: {
    borderWidth: 1,
    borderColor: '#D0D5DD',
    backgroundColor: '#fff',
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 14,
    color: '#182238',
  },
  multiline: {
    minHeight: 64,
    textAlignVertical: 'top',
  },
  row: {
    flexDirection: 'row',
    gap: 10,
  },
  half: {
    flex: 1,
  },
  footer: {
    borderTopWidth: 1,
    borderTopColor: '#F0F0F0',
    backgroundColor: '#fff',
    paddingHorizontal: 16,
    paddingTop: 10,
  },
  footerBtn: {
    marginTop: 0,
    marginBottom: 8,
  },
  primaryBtn: {
    marginTop: 8,
    backgroundColor: '#FF9500',
    borderRadius: 12,
    minHeight: 48,
    alignItems: 'center',
    justifyContent: 'center',
  },
  primaryBtnDisabled: {
    opacity: 0.7,
  },
  primaryBtnText: {
    color: '#fff',
    fontSize: 15,
    fontWeight: '700',
  },
  sendError: {
    marginTop: 8,
    marginBottom: 4,
    color: '#B42318',
    fontSize: 13,
    fontWeight: '600',
    textAlign: 'center',
  },
  editBtn: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 12,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#D0D5DD',
    marginBottom: 8,
    marginTop: 4,
  },
  editBtnText: {
    fontSize: 14,
    fontWeight: '600',
    color: '#344054',
  },
  invoice: {
    borderWidth: 1,
    borderColor: '#222',
    backgroundColor: '#fff',
    padding: 12,
    marginBottom: 8,
  },
  invoiceTitle: {
    textAlign: 'center',
    fontSize: 18,
    fontWeight: '700',
    color: '#111',
  },
  invoiceSub: {
    textAlign: 'center',
    fontSize: 10,
    color: '#555',
    marginBottom: 12,
  },
  topGrid: {
    flexDirection: 'row',
    borderWidth: 1,
    borderColor: '#222',
  },
  sellerBox: {
    flex: 1.2,
    padding: 10,
    borderRightWidth: 1,
    borderRightColor: '#222',
  },
  sellerName: {
    fontSize: 14,
    fontWeight: '700',
    marginBottom: 4,
    color: '#111',
  },
  sellerAddress: {
    fontSize: 12,
    lineHeight: 17,
    color: '#222',
  },
  metaBox: {
    flex: 1,
  },
  metaCell: {
    padding: 8,
  },
  metaCellBorder: {
    borderTopWidth: 1,
    borderTopColor: '#222',
  },
  metaLabel: {
    fontSize: 10,
    color: '#555',
    marginBottom: 2,
  },
  metaValue: {
    fontSize: 12,
    fontWeight: '700',
    color: '#111',
  },
  buyerBox: {
    borderWidth: 1,
    borderColor: '#222',
    borderTopWidth: 0,
    padding: 10,
  },
  buyerLabel: {
    fontSize: 10,
    fontWeight: '700',
    marginBottom: 4,
    color: '#111',
  },
  buyerName: {
    fontSize: 13,
    fontWeight: '700',
    marginBottom: 3,
    color: '#111',
  },
  buyerAddress: {
    fontSize: 12,
    lineHeight: 17,
    color: '#222',
  },
  table: {
    borderWidth: 1,
    borderColor: '#222',
    borderTopWidth: 0,
  },
  tableHead: {
    flexDirection: 'row',
    backgroundColor: '#F3F3F3',
    borderBottomWidth: 1,
    borderBottomColor: '#222',
  },
  tableRow: {
    flexDirection: 'row',
    borderBottomWidth: 1,
    borderBottomColor: '#222',
  },
  tableTotal: {
    borderBottomWidth: 0,
    backgroundColor: '#FAFAFA',
  },
  th: {
    fontSize: 9,
    fontWeight: '700',
    color: '#111',
    paddingVertical: 7,
    paddingHorizontal: 4,
    textAlign: 'center',
  },
  td: {
    fontSize: 11,
    color: '#111',
    paddingVertical: 8,
    paddingHorizontal: 4,
  },
  colSi: { width: 28, textAlign: 'center' },
  colDesc: { flex: 1.4 },
  colQty: { width: 42, textAlign: 'center' },
  colRate: { width: 58, textAlign: 'right' },
  colAmt: { width: 62, textAlign: 'right' },
  signRow: {
    flexDirection: 'row',
    borderWidth: 1,
    borderColor: '#222',
    borderTopWidth: 0,
    minHeight: 64,
  },
  eoe: {
    flex: 1,
    padding: 8,
    fontSize: 10,
    color: '#555',
    borderRightWidth: 1,
    borderRightColor: '#222',
  },
  signBox: {
    width: '46%',
    padding: 8,
    alignItems: 'flex-end',
  },
  signFor: {
    fontSize: 11,
    fontWeight: '600',
    color: '#111',
  },
  signLabel: {
    marginTop: 28,
    fontSize: 10,
    fontWeight: '700',
    color: '#111',
  },
});
