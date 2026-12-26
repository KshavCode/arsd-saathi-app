import { toastConfig } from '@/constants/toastConfig';
import { ThemeProvider } from '@/context/ThemeContext';
import { useTheme } from '@/hooks/useTheme';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { NavigationContainer } from '@react-navigation/native';
import { createStackNavigator } from '@react-navigation/stack';
import * as Linking from 'expo-linking';
import React, { useEffect, useState } from 'react';
import { ActivityIndicator, View } from 'react-native';
import Toast from 'react-native-toast-message';

import Attendance from './attendance';
import Details from './details';
import Faq from './faq';
import HelpDesk from './helpdesk';
import Home from './home';
import Legal from './legal';
import Login from './login';
import Notice from './notice';
import Scholarship from './scholarship';
import Timetable from './timetable';
import Whatsnew from './whatsnew';

const Stack = createStackNavigator();
const THIRTY_DAYS = 30 * 24 * 60 * 60 * 1000;

const linking = {
  prefixes: [Linking.createURL('/'), 'arsdsaathi://'],
  config: {
    screens: {
      Login: 'login',
      Home: 'home',
      Attendance: 'attendance',
      Details: 'details',
      Helpdesk: 'helpdesk',
      Notice: 'notice',
      Timetable: 'timetable',
      Faq: 'faq',
      Scholarship: 'scholarship',
      Whatsnew: 'whatsnew',
      Legal: 'legal',
    },
  },
};

const getDayMonthKey = (timestampMs) => {
  if (!timestampMs) return null;
  const d = new Date(Number(timestampMs));
  if (isNaN(d.getTime())) return null;
  return `${d.getDate()}-${d.getMonth() + 1}`;
};

export default function Stack1() {
  return (
    <>
      <ThemeProvider>
        <StackContent />
      </ThemeProvider>
      <Toast config={toastConfig} />
    </>
  );
}

function StackContent() {
  const [isAppReady, setIsAppReady] = useState(false);
  const [initialRoute, setInitialRoute] = useState('Login');
  const [homeParams, setHomeParams] = useState({ requiresSync: false });
  const { theme } = useTheme();

  useEffect(() => {
    const verifySession = async () => {
      try {
        const now = Date.now();
        const credentialsStr = await AsyncStorage.getItem('USER_CREDENTIALS');
        const loginTimestampStr = await AsyncStorage.getItem('LOGIN_TIMESTAMP');
        const dataTimestampStr = await AsyncStorage.getItem('DATA_TIMESTAMP');

        if (!credentialsStr || !loginTimestampStr) {
          setInitialRoute('Login');
        } else {
          const loginAge = now - parseInt(loginTimestampStr, 10);
          if (loginAge > THIRTY_DAYS) {
            await AsyncStorage.multiRemove(['USER_CREDENTIALS', 'LOGIN_TIMESTAMP']);
            setInitialRoute('Login');
          } else {
            setInitialRoute('Home');
            const todayKey = getDayMonthKey(now);
            const lastSyncKey = getDayMonthKey(dataTimestampStr);

            if (lastSyncKey !== todayKey) {
              setHomeParams({ requiresSync: true });
            }
          }
        }
      } catch (error) {
        setInitialRoute('Login');
        console.log(error);
      } finally {
        setIsAppReady(true);
      }
    };
    verifySession();
  }, []);

  if (!isAppReady) {
    return (
      <View style={{ flex: 1, backgroundColor: theme.background, justifyContent: 'center', alignItems: 'center' }}>
        <ActivityIndicator size="large" color={theme.primary} />
      </View>
    );
  }

  return (
    <NavigationContainer linking={linking}>
      <Stack.Navigator
        initialRouteName={initialRoute}
        screenOptions={{
          headerShown: false,
          animation: 'slide_from_right',
          detachPreviousScreen: false,
        }}
      >
        <Stack.Screen name="Login" component={Login} />
        <Stack.Screen name="Home" component={Home} initialParams={homeParams} />
        <Stack.Screen name="Attendance" component={Attendance} initialParams={homeParams} />
        <Stack.Screen name="Details" component={Details} initialParams={homeParams} />
        <Stack.Screen name="Helpdesk" component={HelpDesk} initialParams={homeParams} />
        <Stack.Screen name="Notice" component={Notice} initialParams={homeParams} />
        <Stack.Screen name="Timetable" component={Timetable} initialParams={homeParams} />
        <Stack.Screen name="Faq" component={Faq} initialParams={homeParams} />
        <Stack.Screen name="Scholarship" component={Scholarship} initialParams={homeParams} />
        <Stack.Screen name="Whatsnew" component={Whatsnew} initialParams={homeParams} />
        <Stack.Screen name="Legal" component={Legal} />
      </Stack.Navigator>
    </NavigationContainer>
  );
}
