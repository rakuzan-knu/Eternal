import * as React from 'react';
import {
  View,
  Text,
  KeyboardAvoidingView,
  ScrollView,
  Platform,
  Linking,
  Pressable,
  TextInput,
  TouchableWithoutFeedback,
  Keyboard,
  AccessibilityInfo,
  StyleSheet,
  Animated,
  ActivityIndicator,
  Switch,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useForm, Controller, useWatch } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import {
  registerFormSchema,
  calendarBirthDate,
  type RegisterFormDto,
  calculatePasswordStrength,
  registrationAgeBand,
  REGISTRATION_TERMS_VERSION,
} from '@social-network/shared-contracts';
import {
  useRegister,
  useRegistrationPolicy,
  useCheckUsername,
  type RegisterPayload,
} from '@social-network/shared-api-client';
import { useAuthStore } from '@social-network/shared-stores';
import { Button, Input, PasswordInput, Select, Alert, GlassCard, AuthFooter } from '@/shared/ui';
import { haptics, useScreenSecurity, getClipboardEmail, useDebounce } from '@/shared/lib';
import { ChevronLeft, Check, X } from 'lucide-react-native';
import axios from 'axios';
import { formatDate, msg, tr, trKnown, useLanguage } from '@/shared/lib/i18n';

const monthName = (index: number) =>
  index < 0 ? '' : formatDate(new Date(2000, index, 1), { month: 'long' });

const GENDERS = [msg('Male'), msg('Female'), msg('Custom')] as const;

const MONTHS = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];

const CURRENT_YEAR = new Date().getFullYear();
const YEARS = Array.from({ length: CURRENT_YEAR - 1920 + 1 }, (_, i) => String(CURRENT_YEAR - i));

export interface RegisterScreenProps {
  onNavigateLogin: () => void;
  onSuccess?: () => void;
}

export function RegistrationFields({ onNavigateLogin, onSuccess }: RegisterScreenProps) {
  // 1. Enterprise Screen Security: prevent screenshots / recordings
  useScreenSecurity(true);

  const insets = useSafeAreaInsets();
  const [errorMessage, setErrorMessage] = React.useState<string | null>(null);
  const [reduceMotion, setReduceMotion] = React.useState(false);
  const [clipboardEmail, setClipboardEmail] = React.useState<string | null>(null);
  const registerMutation = useRegister();
  const setSession = useAuthStore((state) => state.setSession);
  const ukrainian = useLanguage() === 'uk';
  const [countryOfResidence, setCountryOfResidence] = React.useState('');
  const [acceptedTerms, setAcceptedTerms] = React.useState(false);
  const [guardianApproval, setGuardianApproval] = React.useState(false);
  const countryLabel = ukrainian ? 'Україна' : 'Ukraine';
  const otherCountryLabel = ukrainian ? 'Інша країна' : 'Another country';

  // Apple Error Shake Animation
  const shakeAnim = React.useRef(new Animated.Value(0)).current;

  const triggerShake = React.useCallback(() => {
    if (reduceMotion) return;
    shakeAnim.setValue(0);
    Animated.sequence([
      Animated.timing(shakeAnim, {
        toValue: -6,
        duration: 40,
        useNativeDriver: Platform.OS !== 'web',
      }),
      Animated.timing(shakeAnim, {
        toValue: 6,
        duration: 50,
        useNativeDriver: Platform.OS !== 'web',
      }),
      Animated.timing(shakeAnim, {
        toValue: -5,
        duration: 45,
        useNativeDriver: Platform.OS !== 'web',
      }),
      Animated.timing(shakeAnim, {
        toValue: 5,
        duration: 45,
        useNativeDriver: Platform.OS !== 'web',
      }),
      Animated.timing(shakeAnim, {
        toValue: -3,
        duration: 40,
        useNativeDriver: Platform.OS !== 'web',
      }),
      Animated.timing(shakeAnim, {
        toValue: 3,
        duration: 40,
        useNativeDriver: Platform.OS !== 'web',
      }),
      Animated.timing(shakeAnim, {
        toValue: 0,
        duration: 30,
        useNativeDriver: Platform.OS !== 'web',
      }),
    ]).start();
  }, [reduceMotion, shakeAnim]);

  const scrollViewRef = React.useRef<ScrollView>(null);
  const fieldOffsets = React.useRef<Record<string, number>>({});

  const firstNameRef = React.useRef<TextInput>(null);
  const lastNameRef = React.useRef<TextInput>(null);
  const usernameRef = React.useRef<TextInput>(null);
  const identityRef = React.useRef<TextInput>(null);
  const passwordRef = React.useRef<TextInput>(null);
  const confirmPasswordRef = React.useRef<TextInput>(null);

  React.useEffect(() => {
    AccessibilityInfo.isReduceMotionEnabled().then(setReduceMotion);
    getClipboardEmail().then((email) => {
      if (email) setClipboardEmail(email);
    });
  }, []);

  const {
    control,
    handleSubmit,
    setValue,
    formState: { errors, isSubmitting },
  } = useForm<RegisterFormDto>({
    resolver: zodResolver(registerFormSchema),
    mode: 'onTouched',
    defaultValues: {
      firstName: '',
      lastName: '',
      username: '',
      birthMonth: '',
      birthDay: '',
      birthYear: '',
      gender: '',
      identity: '',
      password: '',
      confirmPassword: '',
    },
  });

  const selectedMonth = useWatch({ control, name: 'birthMonth' });
  const selectedYear = useWatch({ control, name: 'birthYear' });
  const selectedDay = useWatch({ control, name: 'birthDay' });
  const selectedBirthday = calendarBirthDate(
    Number(selectedYear),
    MONTHS.indexOf(selectedMonth),
    Number(selectedDay),
  );
  const band = selectedBirthday ? registrationAgeBand(selectedBirthday) : 'UNKNOWN';
  const minor = band === 'AGE_13' || band === 'AGE_14_17';
  React.useEffect(() => setGuardianApproval(false), [band]);
  const passwordValue = useWatch({ control, name: 'password' }) || '';
  const _strengthInfo = calculatePasswordStrength(passwordValue);

  // Live Debounced Username Check
  const usernameValue = useWatch({ control, name: 'username' }) || '';
  const cleanUsername = usernameValue.replace(/^@+/, '').trim();
  const debouncedUsername = useDebounce(cleanUsername, 500);

  const isTypingUsername =
    cleanUsername.length >= 2 && cleanUsername.toLowerCase() !== debouncedUsername.toLowerCase();

  const { data: usernameStatus, isFetching: isCheckingUsername } = useCheckUsername(
    debouncedUsername,
    { enabled: debouncedUsername.length >= 2 },
  );

  const isChecking = isTypingUsername || isCheckingUsername;
  const isAvailable =
    !isChecking && debouncedUsername.length >= 2 && usernameStatus?.isAvailable === true;
  const isTaken =
    !isChecking && debouncedUsername.length >= 2 && usernameStatus?.isAvailable === false;

  // Calculate days in selected month & year (Optimized by React Compiler - zero legacy useMemo)
  const monthIndex = MONTHS.indexOf(selectedMonth);
  const parsedYear = parseInt(selectedYear, 10) || 2000;
  const daysInMonth = monthIndex === -1 ? 31 : new Date(parsedYear, monthIndex + 1, 0).getDate();
  const daysOptions = Array.from({ length: daysInMonth }, (_, i) => String(i + 1));

  const isPending = isSubmitting || registerMutation.isPending;

  const onSubmit = async (data: RegisterFormDto) => {
    try {
      if (isTaken) {
        haptics.error();
        triggerShake();
        scrollViewRef.current?.scrollTo({
          y: Math.max(0, (fieldOffsets.current['username'] || 0) - 20),
          animated: true,
        });
        return;
      }
      if (isChecking) {
        return;
      }

      setErrorMessage(null);
      if (countryOfResidence !== 'UA' || !acceptedTerms || (minor && !guardianApproval)) {
        setErrorMessage(
          ukrainian
            ? 'Оберіть країну проживання та підтвердіть необхідні умови.'
            : 'Select your country of residence and confirm the required terms.',
        );
        return;
      }

      const monthIndex = MONTHS.indexOf(data.birthMonth);
      const birthday = calendarBirthDate(Number(data.birthYear), monthIndex, Number(data.birthDay));
      if (!birthday) return;
      const birthDate = birthday.toISOString();

      const cleanUsername = data.username.trim().replace(/^@+/, '');
      const displayName = `${data.firstName.trim()} ${data.lastName.trim()}`.trim();

      const payload: RegisterPayload = {
        email: data.identity.trim().toLowerCase(),
        username: cleanUsername,
        displayName,
        password: data.password,
        birthDate,
        turnstileToken: data.turnstileToken,
        admission: {
          countryOfResidence: 'UA',
          termsVersion: REGISTRATION_TERMS_VERSION,
          acceptedTerms: true,
          privacyNoticeAcknowledged: true,
          contractingRole: band === 'AGE_13' ? 'PARENT_FOR_CHILD' : 'SELF',
          guardianApproval: minor && guardianApproval,
        },
      };

      const response = await registerMutation.mutateAsync(payload);

      setSession({
        accessToken: response.accessToken,
        refreshToken: response.refreshToken ?? null,
        user: {
          id: response.user.id,
          email: response.user.email,
          username: response.user.username,
          displayName: response.user.displayName,
          avatarUrl: response.user.avatarUrl,
          role: response.user.role,
        },
      });

      haptics.success();
      onSuccess?.();
    } catch (err: unknown) {
      haptics.error();
      triggerShake();
      if (axios.isAxiosError(err)) {
        const status = err.response?.status;
        const serverMessage = err.response?.data?.message;

        if (err.response?.data?.errorCode === 'ACCOUNT_CREATED_SIGN_IN') {
          setErrorMessage(
            ukrainian
              ? 'Акаунт створено, але вхід тимчасово недоступний. Спробуйте увійти через форму входу.'
              : 'Your account was created, but sign-in is temporarily unavailable. Please use the sign-in form.',
          );
          return;
        }

        if (status === 409) {
          setErrorMessage(
            typeof serverMessage === 'string'
              ? serverMessage
              : tr('This email address, phone number or username is already registered.'),
          );
        } else if (Array.isArray(serverMessage)) {
          setErrorMessage(serverMessage.join(', '));
        } else if (typeof serverMessage === 'string') {
          setErrorMessage(serverMessage);
        } else {
          setErrorMessage('Validation failed. Please verify your data.');
        }
      } else {
        setErrorMessage('Failed to connect to the server. Please check your internet connection.');
      }
    }
  };

  const onValidationError = (formErrors: typeof errors) => {
    haptics.error();
    triggerShake();
    AccessibilityInfo.announceForAccessibility('Please fix errors in the form.');

    const errorKeys: (keyof RegisterFormDto)[] = [
      'firstName',
      'lastName',
      'username',
      'birthMonth',
      'birthDay',
      'birthYear',
      'gender',
      'identity',
      'password',
      'confirmPassword',
    ];

    const firstError = errorKeys.find((key) => formErrors[key]);
    if (firstError && typeof fieldOffsets.current[firstError] === 'number') {
      scrollViewRef.current?.scrollTo({
        y: Math.max(0, fieldOffsets.current[firstError] - 20),
        animated: true,
      });
    }
  };

  return (
    <KeyboardAvoidingView
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      style={styles.container}
    >
      <ScrollView
        ref={scrollViewRef}
        style={styles.scrollView}
        contentContainerStyle={[
          styles.scrollContent,
          { paddingBottom: Math.max(64, insets.bottom + 48) },
        ]}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        showsVerticalScrollIndicator={false}
      >
        <TouchableWithoutFeedback
          onPress={Platform.OS === 'web' ? undefined : Keyboard.dismiss}
          accessible={false}
        >
          <View style={styles.contentWrapper}>
            {/* Top Bar matching Web design */}
            <View style={styles.topBar}>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={tr('Go back to Login screen')}
                accessibilityHint={tr('Returns to sign in page')}
                onPress={onNavigateLogin}
                disabled={isPending}
                style={styles.backCircleBtn}
                hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
              >
                <ChevronLeft size={16} color="#a3a3a3" />
              </Pressable>

              <View
                style={[styles.logoBadge, reduceMotion && styles.noGlow]}
                accessibilityRole="image"
                accessibilityLabel="Eternal Logo"
              >
                <Text style={styles.logoText}>E</Text>
              </View>
            </View>

            {/* GlassCard with Apple Micro-Shake Animation */}
            <Animated.View style={[styles.cardWrapper, { transform: [{ translateX: shakeAnim }] }]}>
              <GlassCard style={styles.card} role="form">
                <View style={styles.header} accessibilityRole="header">
                  <Text style={styles.title}>{tr('Get started on Eternal')}</Text>
                  <Text style={styles.subtitle}>
                    {tr('Create an account to connect with friends and communities.')}
                  </Text>
                </View>

                {errorMessage && (
                  <Alert variant="error" onDismiss={() => setErrorMessage(null)}>
                    {errorMessage}
                  </Alert>
                )}

                {/* Name Fields: First Name & Last Name */}
                <View
                  style={styles.twoColumnRow}
                  onLayout={(e) => {
                    fieldOffsets.current['firstName'] = e.nativeEvent.layout.y;
                    fieldOffsets.current['lastName'] = e.nativeEvent.layout.y;
                  }}
                >
                  <View style={styles.flexOne}>
                    <Controller
                      control={control}
                      name="firstName"
                      render={({ field: { onChange, onBlur, value } }) => (
                        <Input
                          ref={firstNameRef}
                          label={tr('Name')}
                          placeholder={tr('First name')}
                          autoCapitalize="words"
                          autoCorrect={false}
                          autoComplete="name-given"
                          textContentType="givenName"
                          returnKeyType="next"
                          onSubmitEditing={() => lastNameRef.current?.focus()}
                          blurOnSubmit={false}
                          value={value}
                          onChangeText={onChange}
                          onBlur={onBlur}
                          editable={!isPending}
                          showClearButton={Boolean(value)}
                          onClear={() => setValue('firstName', '', { shouldValidate: true })}
                          error={trKnown(errors.firstName?.message)}
                        />
                      )}
                    />
                  </View>

                  <View style={styles.flexOne}>
                    <Controller
                      control={control}
                      name="lastName"
                      render={({ field: { onChange, onBlur, value } }) => (
                        <Input
                          ref={lastNameRef}
                          label=" "
                          placeholder={tr('Last name')}
                          autoCapitalize="words"
                          autoCorrect={false}
                          autoComplete="name-family"
                          textContentType="familyName"
                          returnKeyType="next"
                          onSubmitEditing={() => usernameRef.current?.focus()}
                          blurOnSubmit={false}
                          value={value}
                          onChangeText={onChange}
                          onBlur={onBlur}
                          editable={!isPending}
                          showClearButton={Boolean(value)}
                          onClear={() => setValue('lastName', '', { shouldValidate: true })}
                          error={trKnown(errors.lastName?.message)}
                        />
                      )}
                    />
                  </View>
                </View>

                {/* Username Field with Live Debounced Availability Check */}
                <View
                  onLayout={(e) => {
                    fieldOffsets.current['username'] = e.nativeEvent.layout.y;
                  }}
                >
                  <Controller
                    control={control}
                    name="username"
                    render={({ field: { onChange, onBlur, value } }) => (
                      <Input
                        ref={usernameRef}
                        label={tr('Username')}
                        placeholder="@username"
                        autoCapitalize="none"
                        autoCorrect={false}
                        returnKeyType="next"
                        onSubmitEditing={() => identityRef.current?.focus()}
                        blurOnSubmit={false}
                        value={value}
                        onChangeText={(text) => {
                          let sanitized = text;
                          if (sanitized.length > 0 && !sanitized.startsWith('@')) {
                            sanitized = '@' + sanitized.replace(/@/g, '');
                          }
                          onChange(sanitized);
                        }}
                        onBlur={onBlur}
                        editable={!isPending}
                        showClearButton={Boolean(value) && !isChecking && !isAvailable && !isTaken}
                        onClear={() => setValue('username', '', { shouldValidate: true })}
                        rightElement={
                          isChecking ? (
                            <View style={styles.usernameStatusRow}>
                              <ActivityIndicator size="small" color="#c084fc" />
                            </View>
                          ) : isAvailable ? (
                            <View
                              style={styles.usernameStatusRow}
                              accessibilityRole="text"
                              accessibilityLabel={tr('Username is available')}
                            >
                              <Check size={14} color="#10b981" strokeWidth={2.5} />
                              <Text style={styles.usernameAvailableText}>
                                {tr('Available|username')}
                              </Text>
                            </View>
                          ) : isTaken ? (
                            <View
                              style={styles.usernameStatusRow}
                              accessibilityRole="alert"
                              accessibilityLabel={tr('Username is taken')}
                            >
                              <X size={14} color="#ef4444" strokeWidth={2.5} />
                              <Text style={styles.usernameTakenText}>{tr('Taken')}</Text>
                            </View>
                          ) : null
                        }
                        error={
                          trKnown(errors.username?.message) ||
                          (isTaken ? tr('Username is taken') : undefined)
                        }
                      />
                    )}
                  />
                </View>

                {/* Birthday Section matching Web */}
                <View
                  style={styles.sectionBlock}
                  onLayout={(e) => {
                    fieldOffsets.current['birthMonth'] = e.nativeEvent.layout.y;
                    fieldOffsets.current['birthDay'] = e.nativeEvent.layout.y;
                    fieldOffsets.current['birthYear'] = e.nativeEvent.layout.y;
                  }}
                >
                  <View style={styles.sectionHeaderRow}>
                    <Text style={styles.sectionLabel}>{tr('Birthday')}</Text>
                  </View>
                  <Text style={styles.sectionHint}>
                    {tr(
                      'Providing your birthday helps make sure you get the right experience for your age.',
                    )}
                  </Text>
                  <View style={styles.birthdayRow}>
                    <View style={styles.monthCol}>
                      <Controller
                        control={control}
                        name="birthMonth"
                        render={({ field: { onChange, value } }) => (
                          <Select
                            placeholder={tr('Select a month')}
                            error={trKnown(errors.birthMonth?.message)}
                            value={monthName(MONTHS.indexOf(value))}
                            options={MONTHS.map((_, index) => monthName(index))}
                            onChange={(label) => {
                              const val =
                                MONTHS.find((_, index) => monthName(index) === label) ?? label;
                              onChange(val);
                              const monthIdx = MONTHS.indexOf(val);
                              const maxDays = new Date(
                                parseInt(selectedYear, 10) || 2000,
                                monthIdx + 1,
                                0,
                              ).getDate();
                              if (parseInt(selectedDay, 10) > maxDays) {
                                setValue('birthDay', '', { shouldValidate: true });
                              }
                            }}
                            disabled={isPending}
                          />
                        )}
                      />
                    </View>

                    <View style={styles.dayCol}>
                      <Controller
                        control={control}
                        name="birthDay"
                        render={({ field: { onChange, value } }) => (
                          <Select
                            value={value}
                            placeholder={tr('Select a day')}
                            error={trKnown(errors.birthDay?.message)}
                            options={daysOptions}
                            onChange={onChange}
                            disabled={isPending}
                          />
                        )}
                      />
                    </View>

                    <View style={styles.yearCol}>
                      <Controller
                        control={control}
                        name="birthYear"
                        render={({ field: { onChange, value } }) => (
                          <Select
                            value={value}
                            placeholder={tr('Select a year')}
                            error={trKnown(errors.birthYear?.message)}
                            options={YEARS}
                            onChange={(val) => {
                              onChange(val);
                              const monthIdx = MONTHS.indexOf(selectedMonth);
                              const maxDays = new Date(
                                parseInt(val, 10),
                                monthIdx + 1,
                                0,
                              ).getDate();
                              if (parseInt(selectedDay, 10) > maxDays) {
                                setValue('birthDay', '', { shouldValidate: true });
                              }
                            }}
                            disabled={isPending}
                          />
                        )}
                      />
                    </View>
                  </View>
                </View>

                {/* Gender Section matching Web */}
                <View
                  style={styles.sectionBlock}
                  onLayout={(e) => {
                    fieldOffsets.current['gender'] = e.nativeEvent.layout.y;
                  }}
                >
                  <View style={styles.sectionHeaderRow}>
                    <Text style={styles.sectionLabel}>{tr('Gender')}</Text>
                  </View>
                  <Text style={styles.sectionHint}>
                    {tr('You can change who sees your gender on your profile later.')}
                  </Text>
                  <Controller
                    control={control}
                    name="gender"
                    render={({ field: { onChange, value } }) => (
                      <Select
                        value={
                          GENDERS.find((item) => item === value)
                            ? tr(value as (typeof GENDERS)[number])
                            : value
                        }
                        placeholder={tr('Select gender')}
                        options={GENDERS.map((item) => tr(item))}
                        onChange={(next) =>
                          onChange(GENDERS.find((item) => tr(item) === next) ?? next)
                        }
                        disabled={isPending}
                        error={trKnown(errors.gender?.message)}
                      />
                    )}
                  />
                </View>

                {/* Mobile number or email Field */}
                <View
                  onLayout={(e) => {
                    fieldOffsets.current['identity'] = e.nativeEvent.layout.y;
                  }}
                >
                  <Controller
                    control={control}
                    name="identity"
                    render={({ field: { onChange, onBlur, value } }) => (
                      <Input
                        ref={identityRef}
                        label={tr('Mobile number or email')}
                        placeholder={tr('Mobile number or email')}
                        keyboardType="email-address"
                        autoCapitalize="none"
                        autoCorrect={false}
                        autoComplete="email"
                        textContentType="emailAddress"
                        returnKeyType="next"
                        onSubmitEditing={() => passwordRef.current?.focus()}
                        blurOnSubmit={false}
                        value={value}
                        onChangeText={onChange}
                        onBlur={onBlur}
                        editable={!isPending}
                        showClearButton={Boolean(value)}
                        onClear={() => setValue('identity', '', { shouldValidate: true })}
                        pasteSuggestion={clipboardEmail}
                        onPasteSuggestion={() => {
                          if (clipboardEmail) {
                            setValue('identity', clipboardEmail, { shouldValidate: true });
                            haptics.selection();
                            setClipboardEmail(null);
                          }
                        }}
                        error={trKnown(errors.identity?.message)}
                      />
                    )}
                  />
                </View>

                {/* Password Field */}
                <View
                  onLayout={(e) => {
                    fieldOffsets.current['password'] = e.nativeEvent.layout.y;
                  }}
                >
                  <Controller
                    control={control}
                    name="password"
                    render={({ field: { onChange, onBlur, value } }) => (
                      <PasswordInput
                        ref={passwordRef}
                        label={tr('Password')}
                        placeholder={tr('New password')}
                        autoComplete="new-password"
                        textContentType="newPassword"
                        returnKeyType="next"
                        onSubmitEditing={() => confirmPasswordRef.current?.focus()}
                        blurOnSubmit={false}
                        value={value}
                        onChangeText={onChange}
                        onBlur={onBlur}
                        editable={!isPending}
                        showRequirementsChecklist={true}
                        passwordValue={passwordValue}
                        error={trKnown(errors.password?.message)}
                      />
                    )}
                  />
                </View>

                {/* Confirm Password Field with auto-scroll to reveal submit button */}
                <View
                  onLayout={(e) => {
                    fieldOffsets.current['confirmPassword'] = e.nativeEvent.layout.y;
                  }}
                >
                  <Controller
                    control={control}
                    name="confirmPassword"
                    render={({ field: { onChange, onBlur, value } }) => (
                      <PasswordInput
                        ref={confirmPasswordRef}
                        label={tr('Confirm Password')}
                        placeholder={tr('Repeat your password')}
                        autoComplete="new-password"
                        textContentType="newPassword"
                        returnKeyType="done"
                        onSubmitEditing={handleSubmit(onSubmit, onValidationError)}
                        value={value}
                        onChangeText={onChange}
                        onFocus={() => {
                          // Bottom safe scroll: ensure submit button is in view
                          setTimeout(() => {
                            scrollViewRef.current?.scrollToEnd({ animated: true });
                          }, 150);
                        }}
                        onBlur={onBlur}
                        editable={!isPending}
                        error={trKnown(errors.confirmPassword?.message)}
                      />
                    )}
                  />
                </View>

                <Select
                  label={ukrainian ? 'Країна проживання' : 'Country of residence'}
                  placeholder={ukrainian ? 'Оберіть країну' : 'Select your country'}
                  value={
                    countryOfResidence === 'UA'
                      ? countryLabel
                      : countryOfResidence === 'OTHER'
                        ? otherCountryLabel
                        : ''
                  }
                  options={[countryLabel, otherCountryLabel]}
                  onChange={(value) =>
                    setCountryOfResidence(value === countryLabel ? 'UA' : 'OTHER')
                  }
                  disabled={isPending}
                />
                {countryOfResidence === 'OTHER' && (
                  <Text style={styles.disclaimerText}>
                    {ukrainian
                      ? 'Перший запуск доступний для мешканців України.'
                      : 'The initial launch is available to residents of Ukraine.'}
                  </Text>
                )}

                {minor && (
                  <View style={styles.sectionBlock}>
                    <Text style={styles.disclaimerText}>
                      {band === 'AGE_13'
                        ? ukrainian
                          ? 'Я є одним із батьків або законним представником цієї дитини та приймаю умови від її імені.'
                          : 'I am this child’s parent or legal guardian and accept the terms on their behalf.'
                        : ukrainian
                          ? 'Мої батьки або законний представник прочитали умови та погодили моє користування Eternal.'
                          : 'My parent or legal guardian has read the terms and agreed to my use of Eternal.'}
                    </Text>
                    <Switch
                      accessibilityLabel={
                        ukrainian
                          ? 'Підтвердження участі законного представника'
                          : 'Parent or guardian declaration'
                      }
                      value={guardianApproval}
                      onValueChange={setGuardianApproval}
                      disabled={isPending}
                    />
                  </View>
                )}

                <View style={styles.sectionBlock}>
                  <Text style={styles.disclaimerText}>
                    {ukrainian
                      ? 'Я приймаю Умови користування та ознайомився/ознайомилася з Політикою приватності.'
                      : 'I accept the Terms of Use and have read the Privacy Policy.'}
                  </Text>
                  <Switch
                    accessibilityLabel={ukrainian ? 'Прийняття умов' : 'Accept terms'}
                    value={acceptedTerms}
                    onValueChange={setAcceptedTerms}
                    disabled={isPending}
                  />
                </View>
                <Text style={styles.disclaimerText}>
                  <Text
                    style={styles.purpleLink}
                    accessibilityRole="link"
                    accessibilityLabel={tr('Terms')}
                    onPress={() => {
                      void Linking.openURL('https://eternalnet.vercel.app/terms');
                    }}
                    {...({ hitSlop: { top: 8, bottom: 8, left: 8, right: 8 } } as Record<
                      string,
                      unknown
                    >)}
                  >
                    {tr('Terms')}
                  </Text>
                  ,{' '}
                  <Text
                    style={styles.purpleLink}
                    accessibilityRole="link"
                    accessibilityLabel={tr('Privacy Policy')}
                    onPress={() => {
                      void Linking.openURL('https://eternalnet.vercel.app/privacy');
                    }}
                    {...({ hitSlop: { top: 8, bottom: 8, left: 8, right: 8 } } as Record<
                      string,
                      unknown
                    >)}
                  >
                    {tr('Privacy Policy')}
                  </Text>
                </Text>

                <Button
                  title={tr('Create Account')}
                  variant="primary"
                  size="lg"
                  loading={isPending}
                  disabled={
                    countryOfResidence !== 'UA' || !acceptedTerms || (minor && !guardianApproval)
                  }
                  accessibilityLabel={tr('Create Account')}
                  accessibilityHint={tr('Submits registration form to create an account')}
                  onPress={handleSubmit(onSubmit, onValidationError)}
                  style={styles.submitBtn}
                />

                {/* Secondary Button matching web design */}
                <Button
                  title={tr('I already have an account')}
                  variant="secondary"
                  size="lg"
                  disabled={isPending}
                  accessibilityLabel={tr('I already have an account')}
                  accessibilityHint={tr('Navigates back to the login screen')}
                  onPress={onNavigateLogin}
                  style={styles.secondaryBtn}
                />
              </GlassCard>
            </Animated.View>
          </View>
        </TouchableWithoutFeedback>

        {/* Enterprise Footer matching web */}
        <AuthFooter />
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

export function RegisterScreen(props: RegisterScreenProps) {
  const policy = useRegistrationPolicy();
  const language = useLanguage();
  const [contactError, setContactError] = React.useState(false);
  const ukrainian = language === 'uk';
  if (policy.isSuccess && policy.data.registrationOpen) return <RegistrationFields {...props} />;
  const title = ukrainian
    ? 'Нові реєстрації тимчасово недоступні'
    : 'New registrations are temporarily unavailable';
  const message = policy.isPending
    ? ukrainian
      ? 'Перевіряємо доступність реєстрації…'
      : 'Checking registration availability…'
    : policy.isError
      ? ukrainian
        ? 'Не вдалося перевірити доступність. Реєстрація залишається закритою; спробуйте ще раз.'
        : 'Availability could not be checked. Registration remains closed; please try again.'
      : ukrainian
        ? 'Ми перевіряємо регіональні вимоги до допуску й захисту неповнолітніх. Наразі жоден ринок не відкрито для нових реєстрацій.'
        : 'We are reviewing regional admission requirements and protections for minors. No market is currently open for new registrations.';
  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.scrollContent}>
      <View style={styles.contentWrapper}>
        <GlassCard>
          <Text accessibilityRole="header" style={styles.title}>
            {title}
          </Text>
          <Alert variant={policy.isError ? 'error' : 'info'} style={{ marginTop: 16 }}>
            {message}
          </Alert>
          <Text style={[styles.subtitle, { color: '#a3a3a3', marginVertical: 16 }]}>
            {ukrainian
              ? 'Наявні акаунти можуть входити й користуватися налаштуваннями приватності. Експорт даних, запити на видалення та інші звернення щодо ваших прав залишаються доступними.'
              : 'Existing accounts can still sign in and use privacy settings. Data export, deletion requests, and other privacy-rights requests remain available.'}
          </Text>
          <Button
            onPress={props.onNavigateLogin}
            title={ukrainian ? 'Увійти в наявний акаунт' : 'Sign in to an existing account'}
          />
          <Button
            variant="ghost"
            onPress={() => {
              void Linking.openURL('mailto:eternalnet.support@proton.me').catch(() =>
                setContactError(true),
              );
            }}
            title="eternalnet.support@proton.me"
          />
          {contactError && (
            <Alert>
              {ukrainian
                ? 'Не вдалося відкрити пошту. Напишіть на eternalnet.support@proton.me зі своєї поштової програми.'
                : 'The email app could not be opened. Write to eternalnet.support@proton.me from your email app.'}
            </Alert>
          )}
          {policy.isError && (
            <Button
              variant="secondary"
              onPress={() => {
                void policy.refetch();
              }}
              loading={policy.isFetching}
              title={ukrainian ? 'Спробувати ще раз' : 'Try again'}
            />
          )}
        </GlassCard>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    width: '100%',
    backgroundColor: '#050505',
    overflow: 'hidden',
  },
  scrollView: {
    flex: 1,
    width: '100%',
  },
  scrollContent: {
    flexGrow: 1,
    width: '100%',
    paddingHorizontal: 16,
    paddingTop: 24,
    paddingBottom: 64,
    justifyContent: 'center',
    alignItems: 'center',
  },
  cardWrapper: {
    width: '100%',
  },
  usernameStatusRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 4,
    paddingVertical: 2,
  },
  usernameAvailableText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#10b981',
  },
  usernameTakenText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#ef4444',
  },
  contentWrapper: {
    width: '100%',
    maxWidth: 440,
  },
  topBar: {
    width: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    marginBottom: 14,
    paddingHorizontal: 4,
  },
  backCircleBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: '#111112',
    borderWidth: 1,
    borderColor: 'rgba(39, 39, 42, 0.8)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  logoBadge: {
    width: 32,
    height: 32,
    borderRadius: 10,
    backgroundColor: '#9333ea',
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#9333ea',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.35,
    shadowRadius: 10,
    elevation: 4,
  },
  noGlow: {
    shadowOpacity: 0,
    elevation: 0,
  },
  logoText: {
    fontSize: 14,
    fontWeight: '900',
    color: '#ffffff',
  },
  card: {
    width: '100%',
  },
  header: {
    marginBottom: 20,
  },
  title: {
    fontSize: 24,
    fontWeight: '700',
    color: '#ffffff',
    letterSpacing: -0.5,
  },
  subtitle: {
    fontSize: 14,
    color: '#71717a',
    marginTop: 4,
    lineHeight: 20,
  },
  twoColumnRow: {
    flexDirection: 'row',
    gap: 10,
    width: '100%',
  },
  flexOne: {
    flex: 1,
  },
  sectionBlock: {
    width: '100%',
    marginBottom: 14,
  },
  sectionHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 4,
  },
  sectionLabel: {
    fontSize: 11,
    fontWeight: '600',
    color: '#a3a3a3',
    textTransform: 'uppercase',
    letterSpacing: 0.8,
    marginLeft: 2,
  },
  sectionHint: {
    fontSize: 12,
    color: '#71717a',
    marginBottom: 8,
    marginLeft: 2,
    lineHeight: 16,
  },
  birthdayRow: {
    flexDirection: 'row',
    gap: 8,
    width: '100%',
  },
  monthCol: {
    flex: 1.3,
  },
  dayCol: {
    flex: 0.9,
  },
  yearCol: {
    flex: 1.1,
  },
  disclaimerText: {
    fontSize: 11,
    color: '#71717a',
    lineHeight: 16,
    marginTop: 4,
    marginBottom: 14,
  },
  purpleLink: {
    color: '#c084fc',
    fontWeight: '500',
  },
  submitBtn: {
    marginBottom: 12,
  },
  secondaryBtn: {
    marginTop: 2,
  },
});
