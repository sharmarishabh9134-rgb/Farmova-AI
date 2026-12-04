Warning: truncated output (original token count: 13917)
Total output lines: 291

import { createContext, useContext, useEffect, useState } from 'react'
import type { ReactNode } from 'react'

export type Language = 'en' | 'hi' | 'kn' | 'ta' | 'te'
const storageKey = 'farmova.language'

const kannada: Record<string, string> = {
  'Overview': 'ಅವಲೋಕನ', 'AI Plant Scanner': 'AI ಸಸ್ಯ ಸ್ಕ್ಯಾನರ್', 'My Farms': 'ನನ್ನ ಹೊಲಗಳು',
  '3D Field View': '3D ಹೊಲದ ನೋಟ', 'Weather Intelligence': 'ಹವಾಮಾನ ಮಾಹಿತಿ', 'Disease Treatment': 'ರೋಗ ಚಿಕಿತ್ಸೆ',
  'Explore an interactive 3D farm layout and its crop zones.': 'ಸಂವಹನಾತ್ಮಕ 3D ಹೊಲದ ವಿನ್ಯಾಸ ಮತ್ತು ಬೆಳೆ ವಲಯಗಳನ್ನು ಅನ್ವೇಷಿಸಿ.',
  'Drag to rotate': 'ತಿರುಗಿಸಲು ಎಳೆಯಿರಿ', 'Scroll to zoom': 'ಜೂಮ್ ಮಾಡಲು ಸ್ಕ್ರಾಲ್ ಮಾಡಿ',
  'Click a plot to select': 'ಆಯ್ಕೆ ಮಾಡಲು ಹೊಲದ ಭಾಗವನ್ನು ಕ್ಲಿಕ್ ಮಾಡಿ',
  'Interactive 3D model of a demo farm with six selectable crop zones': 'ಆಯ್ಕೆ ಮಾಡಬಹುದಾದ ಆರು ಬೆಳೆ ವಲಯಗಳಿರುವ ಮಾದರಿ ಹೊಲದ ಸಂವಹನಾತ್ಮಕ 3D ಮಾದರಿ',
  'This 3D layout is illustrative. It does not represent measured farm boundaries or live crop conditions.': 'ಈ 3D ವಿನ್ಯಾಸವು ಉದಾಹರಣೆಗೆ ಮಾತ್ರ. ಇದು ಅಳೆಯಲಾದ ಹೊಲದ ಗಡಿಗಳು ಅಥವಾ ನೈಜ ಬೆಳೆ ಸ್ಥಿತಿಯನ್ನು ತೋರಿಸುವುದಿಲ್ಲ.',
  'Click any plot in the 3D view or choose a zone below it.': '3D ನೋಟದಲ್ಲಿರುವ ಹೊಲದ ಭಾಗವನ್ನು ಕ್ಲಿಕ್ ಮಾಡಿ ಅಥವಾ ಕೆಳಗಿನ ವಲಯವನ್ನು ಆಯ್ಕೆಮಾಡಿ.',
  'Orchard': 'ಹಣ್ಣಿನ ತೋಟ', 'Vegetable beds': 'ತರಕಾರಿ ಬೆಡ್‌ಗಳು', 'Cover crops': 'ಕವರ್ ಬೆಳೆಗಳು',
  'Greenhouse rows': 'ಹಸಿರುಮನೆ ಸಾಲುಗಳು', 'Market garden': 'ಮಾರುಕಟ್ಟೆ ತೋಟ', 'Nursery': 'ಸಸಿಮಡಿ',
  'Scan History': 'ಸ್ಕ್ಯಾನ್ ಇತಿಹಾಸ',
  'Agriculture Resources': 'ಕೃಷಿ ಸಂಪನ್ಮೂಲಗಳು',
  'Market Intelligence': 'ಮಾರುಕಟ್ಟೆ ಮಾಹಿತಿ', 'Market filters': 'ಮಾರುಕಟ್ಟೆ ಫಿಲ್ಟರ್‌ಗಳು',
  'Compare official mandi prices with the Government of India MSP for the selected crop season.': 'ಆಯ್ಕೆ ಮಾಡಿದ ಬೆಳೆ ಋತುವಿನ ಅಧಿಕೃತ ಮಂಡಿ ಬೆಲೆಗಳನ್ನು ಭಾರತ ಸರ್ಕಾರದ MSP ಜೊತೆ ಹೋಲಿಸಿ.',
  'Refresh prices': 'ಬೆಲೆಗಳನ್ನು ರಿಫ್ರೆಶ್ ಮಾಡಿ', 'Crop': 'ಬೆಳೆ', 'State': 'ರಾಜ್ಯ', 'District': 'ಜಿಲ್ಲೆ',
  'Mandi / market': 'ಮಂಡಿ / ಮಾರುಕಟ್ಟೆ', 'All available states': 'ಲಭ್ಯವಿರುವ ಎಲ್ಲಾ ರಾಜ್ಯಗಳು',
  'All available districts': 'ಲಭ್ಯವಿರುವ ಎಲ್ಲಾ ಜಿಲ್ಲೆಗಳು', 'All available mandis': 'ಲಭ್ಯವಿರುವ ಎಲ್ಲಾ ಮಂಡಿಗಳು',
  'MSP season': 'MSP ಋತು', 'Marketing year': 'ಮಾರುಕಟ್ಟೆ ವರ್ಷ', 'Mandi price': 'ಮಂಡಿ ಬೆಲೆ',
  'Official MSP': 'ಅಧಿಕೃತ MSP', 'quintal': 'ಕ್ವಿಂಟಾಲ್', 'Reported arrival date': 'ವರದಿಯಾದ ಆಗಮನ ದಿನಾಂಕ',
  'Range': 'ಬೆಲೆ ವ್ಯಾಪ್ತಿ', 'difference': 'ವ್ಯತ್ಯಾಸ', 'below MSP': 'MSP ಗಿಂತ ಕಡಿಮೆ', 'above MSP': 'MSP ಗಿಂತ ಹೆಚ್ಚು',
  'Market price is below MSP.': 'ಮಾರುಕಟ್ಟೆ ಬೆಲೆ MSP ಗಿಂತ ಕಡಿಮೆಯಿದೆ.',
  'Market price is at MSP.': 'ಮಾರುಕಟ್ಟೆ ಬೆಲೆ MSP ಗೆ ಸಮವಾಗಿದೆ.',
  'Market price is above MSP.': 'ಮಾರುಕಟ್ಟೆ ಬೆಲೆ MSP ಗಿಂತ ಹೆಚ್ಚಾಗಿದೆ.',
  'The latest market report is for an earlier arrival date; check the source for newer updates.': 'ಇತ್ತೀಚಿನ ಮಾರುಕಟ್ಟೆ ವರದಿ ಹಿಂದಿನ ಆಗಮನ ದಿನಾಂಕದ್ದಾಗಿದೆ; ಹೊಸ ಮಾಹಿತಿಗಾಗಿ ಮೂಲವನ್ನು ಪರಿಶೀಲಿಸಿ.',
  'Reported modal-price history': 'ವರದಿಯಾದ ಸರಾಸರಿ ಬೆಲೆ ಇತಿಹಾಸ',
  'Only official records returned for this selection are shown.': 'ಈ ಆಯ್ಕೆಗೆ ಅಧಿಕೃತ ಮೂಲದಿಂದ ಬಂದ ದಾಖಲೆಗಳನ್ನು ಮಾತ್ರ ತೋರಿಸಲಾಗಿದೆ.',
  'A history chart will appear when the official source returns multiple records for this mandi and crop.': 'ಈ ಮಂಡಿ ಮತ್ತು ಬೆಳೆಗೆ ಅಧಿಕೃತ ಮೂಲವು ಹಲವು ದಾಖಲೆಗಳನ್ನು ನೀಡಿದಾಗ ಇತಿಹಾಸದ ಚಾರ್ಟ್ ಕಾಣಿಸುತ್ತದೆ.',
  'Data sources and update time': 'ಡೇಟಾ ಮೂಲಗಳು ಮತ್ತು ನವೀಕರಣ ಸಮಯ', 'retrieved': 'ಪಡೆದ ಸಮಯ',
  'MSP source': 'MSP ಮೂಲ', 'Modal price': 'ಸರಾಸರಿ ಬೆಲೆ',
  'Trusted Indian agriculture information from official statistics, markets, research and government sources.': 'ಅಧಿಕೃತ ಅಂಕಿಅಂಶಗಳು, ಮಾರುಕಟ್ಟೆಗಳು, ಸಂಶೋಧನೆ ಮತ್ತು ಸರ್ಕಾರಿ ಮೂಲಗಳಿಂದ ವಿಶ್ವಾಸಾರ್ಹ ಭಾರತೀಯ ಕೃಷಿ ಮಾಹಿತಿ.',
  'These links open external official websites. Farmova AI does not host or display their live data.': 'ಈ ಲಿಂಕ್‌ಗಳು ಬಾಹ್ಯ ಅಧಿಕೃತ ವೆಬ್‌ಸೈಟ್‌ಗಳನ್ನು ತೆರೆಯುತ್ತವೆ. ಫಾರ್ಮೋವಾ AI ಅವುಗಳ ನೇರ ಡೇಟಾವನ್ನು ಹೋಸ್ಟ್ ಮಾಡುವುದಿಲ್ಲ ಅಥವಾ ತೋರಿಸುವುದಿಲ್ಲ.',
  'Official agriculture websites': 'ಅಧಿಕೃತ ಕೃಷಿ ವೆಬ್‌ಸೈಟ್‌ಗಳು', 'Official website': 'ಅಧಿಕೃತ ವೆಬ್‌ಸೈಟ್', 'Open Website': 'ವೆಬ್‌ಸೈಟ್ ತೆರೆಯಿರಿ',
  'UPAg – Unified Portal for Agricultural Statistics': 'UPAg – ಕೃಷಿ ಅಂಕಿಅಂಶಗಳ ಏಕೀಕೃತ ಪೋರ್ಟಲ್',
  'Explore agricultural statistics, crop area, production and yield information.': 'ಕೃಷಿ ಅಂಕಿಅಂಶಗಳು, ಬೆಳೆ ಪ್ರದೇಶ, ಉತ್ಪಾದನೆ ಮತ್ತು ಇಳುವರಿ ಮಾಹಿತಿಯನ್ನು ನೋಡಿ.',
  'Check agricultural market information, mandi prices and commodity arrivals.': 'ಕೃಷಿ ಮಾರುಕಟ್ಟೆ ಮಾಹಿತಿ, ಮಂಡಿ ಬೆಲೆಗಳು ಮತ್ತು ಸರಕು ಆಗಮನವನ್ನು ಪರಿಶೀಲಿಸಿ.',
  'ICAR – Indian Council of Agricultural Research': 'ICAR – ಭಾರತೀಯ ಕೃಷಿ ಸಂಶೋಧನಾ ಮಂಡಳಿ',
  'Explore agricultural research, crop technologies, farming practices and scientific guidance.': 'ಕೃಷಿ ಸಂಶೋಧನೆ, ಬೆಳೆ ತಂತ್ರಜ್ಞಾನ, ಕೃಷಿ ಪದ್ಧತಿಗಳು ಮತ್ತು ವೈಜ್ಞಾನಿಕ ಮಾರ್ಗದರ್ಶನವನ್ನು ನೋಡಿ.',
  'Access government agriculture schemes, official announcements, policies and farmer-related information.': 'ಸರ್ಕಾರಿ ಕೃಷಿ ಯೋಜನೆಗಳು, ಅಧಿಕೃತ ಪ್ರಕಟಣೆಗಳು, ನೀತಿಗಳು ಮತ್ತು ರೈತರಿಗೆ ಸಂಬಂಧಿಸಿದ ಮಾಹಿತಿಯನ್ನು ಪಡೆಯಿರಿ.',
  'Preferred reply language': 'ಉತ್ತರದ ಆದ್ಯತೆಯ ಭಾಷೆ',
  'Farm context': 'ಹೊಲದ ಸಂದರ್ಭ', 'Crop context': 'ಬೆಳೆಯ ಸಂದರ್ಭ',
  'No crop selected': 'ಯಾವುದೇ ಬೆಳೆ ಆಯ್ಕೆಮಾಡಿಲ್ಲ', 'Latest screening context': 'ಇತ್ತೀಚಿನ ಸ್ಕ್ಯಾನ್ ಮಾಹಿತಿ',
  'Your saved scan result will be included when available.': 'ಲಭ್ಯವಿದ್ದರೆ ನಿಮ್ಮ ಉಳಿಸಿದ ಸ್ಕ್ಯಾನ್ ಫಲಿತಾಂಶವನ್ನು ಸೇರಿಸಲಾಗುತ್ತದೆ.',
  'No AI answer was saved for this question.': 'ಈ ಪ್ರಶ್ನೆಗೆ AI ಉತ್ತರವನ್ನು ಉಳಿಸಲಾಗಿಲ್ಲ.',
  'Ask about crop symptoms, pests, soil, irrigation, or prevention.': 'ಬೆಳೆ ಲಕ್ಷಣಗಳು, ಕೀಟಗಳು, ಮಣ್ಣು, ನೀರಾವರಿ ಅಥವಾ ತಡೆಗಟ್ಟುವಿಕೆ ಬಗ್ಗೆ ಕೇಳಿ.',
  'Farmova is preparing a careful answer…': 'ಫಾರ್ಮೋವಾ ಎಚ್ಚರಿಕೆಯಿಂದ ಉತ್ತರ ಸಿದ್ಧಪಡಿಸುತ್ತಿದೆ…',
  'Farmova workspace': 'ಫಾರ್ಮೋವಾ ಕಾರ್ಯಸ್ಥಳ', 'Farmer account': 'ರೈತರ ಖಾತೆ',
  'Choose language': 'ಭಾಷೆ ಆಯ್ಕೆಮಾಡಿ', 'English': 'ಇಂಗ್ಲಿಷ್', 'Hindi': 'ಹಿಂದಿ', 'Kannada': 'ಕನ್ನಡ',
  'FARM OVERVIEW': 'ಹೊಲದ ಅವಲೋಕನ', 'Your farm. Your intelligence.': 'ನಿಮ್ಮ ಹೊಲ. ನಿಮ್ಮ ಜಾಣ್ಮೆ.',
  'Your future.': 'ನಿಮ್ಮ ಭವಿಷ್ಯ.', 'Review leaf screenings, field alerts and conditions across your farms.': 'ನಿಮ್ಮ ಹೊಲಗಳ ಎಲೆ ಪರೀಕ್ಷೆ, ಹೊಲದ ಎಚ್ಚರಿಕೆಗಳು ಮತ್ತು ಹವಾಮಾನ ಸ್ಥಿತಿಯನ್ನು ಪರಿಶೀಲಿಸಿ.',
  'Scan a leaf': 'ಎಲೆಯನ್ನು ಸ್ಕ್ಯಾನ್ ಮಾಡಿ', 'Total scans': 'ಒಟ್ಟು ಸ್ಕ್ಯಾನ್‌ಗಳು',
  'Healthy plants': 'ಆರೋಗ್ಯಕರ ಸಸ್ಯಗಳು', 'Diseases detected': 'ಪತ್ತೆಯಾದ ರೋಗಗಳು', 'Weather risk': 'ಹವಾಮಾನ ಅಪಾಯ',
  'Review alerts': 'ಎಚ್ಚರಿಕೆಗಳನ್ನು ಪರಿಶೀಲಿಸಿ', 'Not assessed': 'ಮೌಲ್ಯಮಾಪನ ಮಾಡಿಲ್ಲ',
  'Crop health counts reflect the 100 most recent scans.': 'ಬೆಳೆ ಆರೋಗ್ಯದ ಎಣಿಕೆ ಇತ್ತೀಚಿನ 100 ಸ್ಕ್ಯಾನ್‌ಗಳನ್ನು ಆಧರಿಸಿದೆ.',
  'Crop health overview': 'ಬೆಳೆ ಆರೋಗ್ಯದ ಅವಲೋಕನ', 'Healthy': 'ಆರೋಗ್ಯಕರ', 'Disease detected': 'ರೋಗ ಪತ್ತೆಯಾಗಿದೆ',
  'No crop health results yet': 'ಬೆಳೆ ಆರೋಗ್ಯದ ಫಲಿತಾಂಶಗಳಿಲ್ಲ', 'Your saved scans will appear here.': 'ನೀವು ಉಳಿಸಿದ ಸ್ಕ್ಯಾನ್‌ಗಳು ಇಲ್ಲಿ ಕಾಣಿಸುತ್ತವೆ.',
  'Open scanner': 'ಸ್ಕ್ಯಾನರ್ ತೆರೆಯಿರಿ', 'Recent scans': 'ಇತ್ತೀಚಿನ ಸ್ಕ್ಯಾನ್‌ಗಳು', 'View history': 'ಇತಿಹಾಸ ನೋಡಿ',
  'Crop unspecified': 'ಬೆಳೆ ತಿಳಿಸಿಲ್ಲ', 'No recent scans': 'ಇತ್ತೀಚಿನ ಸ್ಕ್ಯಾನ್‌ಗಳಿಲ್ಲ', 'Farm forecast': 'ಹೊಲದ ಹವಾಮಾನ ಮುನ್ಸೂಚನೆ',
  'View weather': 'ಹವಾಮಾನ ನೋಡಿ', 'Current conditions': 'ಪ್ರಸ್ತುತ ಹವಾಮಾನ', 'No forecast to show': 'ಮುನ್ಸೂಚನೆ ಲಭ್ಯವಿಲ್ಲ',
  'Add a farm with coordinates to see its forecast.': 'ಮುನ್ಸೂಚನೆ ನೋಡಲು ಸ್ಥಳ ನಿರ್ದೇಶಾಂಕಗಳೊಂದಿಗೆ ಹೊಲವನ್ನು ಸೇರಿಸಿ.',
  'Disease risk alerts': 'ರೋಗ ಅಪಾಯದ ಎಚ್ಚರಿಕೆಗಳು', 'View field': 'ಹೊಲ ನೋಡಿ', 'No active field alerts': 'ಸಕ್ರಿಯ ಹೊಲದ ಎಚ್ಚರಿಕೆಗಳಿಲ್ಲ',
  'Available alerts appear when logged for your zones.': 'ನಿಮ್ಮ ವಲಯಗಳಿಗೆ ಎಚ್ಚರಿಕೆಗಳು ದಾಖಲಾದಾಗ ಇಲ್ಲಿ ಕಾಣಿಸುತ್ತವೆ.',
  'Farm activity': 'ಹೊಲದ ಚಟುವಟಿಕೆ', 'Updated': 'ನವೀಕರಿಸಲಾಗಿದೆ', 'No farms added': 'ಹೊಲಗಳನ್ನು ಸೇರಿಸಿಲ್ಲ',
  'Quick actions': 'ತ್ವರಿತ ಕ್ರಮಗಳು', 'Manage farms': 'ಹೊಲಗಳನ್ನು ನಿರ್ವಹಿಸಿ', 'Ask the assistant': 'ಸಹಾಯಕರನ್ನು ಕೇಳಿ',
  'Manage your language preference and account security.': 'ನಿಮ್ಮ ಭಾಷೆಯ ಆಯ್ಕೆ ಮತ್ತು ಖಾತೆಯ ಭದ್ರತೆಯನ್ನು ನಿರ್ವಹಿಸಿ.',
  'Manage your Farmova account and contact details.': 'ನಿಮ್ಮ ಫಾರ್ಮೋವಾ ಖಾತೆ ಮತ್ತು ಸಂಪರ್ಕ ವಿವರಗಳನ್ನು ನಿರ್ವಹಿಸಿ.',
  'Preferred language': 'ಆದ್ಯತೆಯ ಭಾಷೆ', 'Personal information': 'ವೈಯಕ್ತಿಕ ಮಾಹಿತಿ', 'Full name': 'ಪೂರ್ಣ ಹೆಸರು',
  'Region': 'ಪ್ರದೇಶ', 'Phone number': 'ದೂರವಾಣಿ ಸಂಖ್ಯೆ', 'Language': 'ಭಾಷೆ', 'Select language': 'ಭಾಷೆ ಆಯ್ಕೆಮಾಡಿ',
  'Save changes': 'ಬದಲಾವಣೆಗಳನ್ನು ಉಳಿಸಿ', 'Change password': 'ಪಾಸ್‌ವರ್ಡ್ ಬದಲಾಯಿಸಿ', 'Current password': 'ಪ್ರಸ್ತುತ ಪಾಸ್‌ವರ್ಡ್',
  'New password': 'ಹೊಸ ಪಾಸ್‌ವರ್ಡ್', 'Confirm new password': 'ಹೊಸ ಪಾಸ್‌ವರ್ಡ್ ದೃಢೀಕರಿಸಿ', 'Account details': 'ಖಾತೆಯ ವಿವರಗಳು',
  'Email': 'ಇಮೇಲ್', 'Member since': 'ಸದಸ್ಯರಾದ ದಿನಾಂಕ', 'Passwords do not match.': 'ಪಾಸ್‌ವರ್ಡ್‌ಗಳು ಹೊಂದಿಕೆಯಾಗುತ್ತಿಲ್ಲ.',
  'Changes saved.': 'ಬದಲಾವಣೆಗಳನ್ನು ಉಳಿಸಲಾಗಿದೆ.',
  'Look up curated disease guidance and revisit saved questions.': 'ಪರಿಶೀಲಿತ ರೋಗ ಮಾರ್ಗದರ್ಶನವನ್ನು ಹುಡುಕಿ ಮತ್ತು ಉಳಿಸಿದ ಪ್ರಶ್ನೆಗಳನ್ನು ಮತ್ತೆ ನೋಡಿ.',
  'Farmova assistant': 'ಫಾರ್ಮೋವಾ ಸಹಾಯಕ', 'Language preference': 'ಭಾಷೆಯ ಆಯ್ಕೆ',
  'The current assistant looks up exact disease codes. Free-form advice and translated replies are unavailable.': 'ಈ ಸಹಾಯಕ ನಿಖರ ರೋಗ ಸಂಕೇತಗಳನ್ನು ಹುಡುಕುತ್ತದೆ. ಮುಕ್ತ ಸಲಹೆ ಮತ್ತು ಅನುವಾದಿತ ಉತ್ತರಗಳು ಲಭ್ಯವಿಲ್ಲ.',
  'No matching guidance was found in the catalog.': 'ಪಟ್ಟಿಯಲ್ಲಿ ಹೊಂದುವ ಮಾರ್ಗದರ್ಶನ ಕಂಡುಬಂದಿಲ್ಲ.',
  'Start a conversation': 'ಸಂಭಾಷಣೆ ಆರಂಭಿಸಿ', 'Enter a disease code from the treatment catalog.': 'ಚಿಕಿತ್ಸಾ ಪಟ್ಟಿಯಲ್ಲಿರುವ ರೋಗ ಸಂಕೇತವನ್ನು ನಮೂದಿಸಿ.',
  'Working on your request…': 'ನಿಮ್ಮ ವಿನಂತಿ ಪ್ರಕ್ರಿಯೆಯಲ್ಲಿದೆ…', 'Message to Farmova': 'ಫಾರ್ಮೋವಾಕ್ಕೆ ಸಂದೇಶ',
  'Enter a disease code or question': 'ರೋಗ ಸಂಕೇತ ಅಥವಾ ಪ್ರಶ್ನೆಯನ್ನು ನಮೂದಿಸಿ', 'Send message': 'ಸಂದೇಶ ಕಳುಹಿಸಿ',
  'Clear chat': 'ಚಾಟ್ ಅಳಿಸಿ', 'Delete all saved assistant messages?': 'ಉಳಿಸಿದ ಎಲ್ಲಾ ಸಹಾಯಕ ಸಂದೇಶಗಳನ್ನು ಅಳಿಸಬೇಕೆ?',
  'Retry': 'ಮತ್ತೆ ಪ್ರಯತ್ನಿಸಿ', 'Loading…': 'ಲೋಡ್ ಆಗುತ್ತಿದೆ…', 'Loading workspace…': 'ಕಾರ್ಯಸ್ಥಳ ಲೋಡ್ ಆಗುತ್ತಿದೆ…',
  'Back to overview': 'ಅವಲೋಕನಕ್ಕೆ ಹಿಂತಿರುಗಿ',
  'Upload a clear photo of one leaf for disease screening.': 'ರೋಗ ಪರೀಕ್ಷೆಗೆ ಒಂದು ಎಲೆಯ ಸ್ಪಷ್ಟ ಚಿತ್ರವನ್ನು ಅಪ್‌ಲೋಡ್ ಮಾಡಿ.',
  'Drop a leaf image here': 'ಎಲೆಯ ಚಿತ್ರವನ್ನು ಇಲ್ಲಿ ಬಿಡಿ', 'JPEG or PNG · up to 5 MiB': 'JPEG ಅಥವಾ PNG · ಗರಿಷ್ಠ 5 MiB',
  'Browse device': 'ಸಾಧನದಿಂದ ಆಯ್ಕೆಮಾಡಿ', 'Replace': 'ಬದಲಾಯಿಸಿ', 'Remove image': 'ಚಿತ್ರ ತೆಗೆದುಹಾಕಿ',
  'Crop name': 'ಬೆಳೆಯ ಹೆಸರು', 'e.g. Tomato': 'ಉದಾ. ಟೊಮೆಟೊ',
  'Farm': 'ಹೊಲ', 'No farm selected': 'ಯಾವುದೇ ಹೊಲ ಆಯ್ಕೆ ಮಾಡಿಲ್ಲ', 'Farm options unavailable.': 'ಹೊಲದ ಆಯ್ಕೆಗಳು ಲಭ್ಯವಿಲ್ಲ.',
  'Screening result': 'ಪರೀಕ್ಷೆಯ ಫಲಿತಾಂಶ', 'Screening in progress': 'ಪರೀಕ್ಷೆ ನಡೆಯುತ್ತಿದೆ',
  'No reliable classification': 'ವಿಶ್ವಾಸಾರ್ಹ ವರ್ಗೀಕರಣ ಸಾಧ್ಯವಾಗಲಿಲ್ಲ', 'Unspecified': 'ನಿರ್ದಿಷ್ಟಪಡಿಸಿಲ್ಲ',
  'Model confidence': 'ಮಾದರಿಯ ವಿಶ್ವಾಸ ಮಟ್ಟ', 'Unavailable': 'ಲಭ್ಯವಿಲ್ಲ', 'Look up treatment': 'ಚಿಕಿತ್ಸೆ ಹುಡುಕಿ',
  'View saved scan': 'ಉಳಿಸಿದ ಸ್ಕ್ಯಾನ್ ನೋಡಿ', 'Waiting for a leaf photo': 'ಎಲೆಯ ಚಿತ್ರಕ್ಕಾಗಿ ಕಾಯುತ್ತಿದೆ',
  'Your result and any uncertainty warning will appear here.': 'ಫಲಿತಾಂಶ ಮತ್ತು ಅನಿಶ್ಚಿತತೆಯ ಎಚ್ಚರಿಕೆ ಇಲ್ಲಿ ಕಾಣಿಸುತ್ತವೆ.',
  'Something went wrong. Please try again.': 'ಏನೋ ತಪ್ಪಾಗಿದೆ. ಮತ್ತೆ ಪ್ರಯತ್ನಿಸಿ.',
  'Farmova’s backend could not be reached. Check your connection and try again.': 'ಫಾರ್ಮೋವಾ ಸರ್ವರ್ ಸಂಪರ್ಕವಾಗಲಿಲ್ಲ. ಸಂಪರ್ಕ ಪರಿಶೀಲಿಸಿ ಮತ್ತೆ ಪ್ರಯತ್ನಿಸಿ.',
  'The service could not complete this request. Please try again.': 'ಈ ವಿನಂತಿಯನ್ನು ಪೂರ್ಣಗೊಳಿಸಲಾಗಲಿಲ್ಲ. ಮತ್ತೆ ಪ್ರಯತ್ನಿಸಿ.',
  'Create your account': 'ನಿಮ್ಮ ಖಾತೆ ರಚಿಸಿ', 'Welcome back.': 'ಮತ್ತೆ ಸ್ವಾಗತ.', 'Forgot password?': 'ಪಾಸ್‌ವರ್ಡ್ ಮರೆತಿರಾ?',
  'Password recovery is currently unavailable.': 'ಈಗ ಪಾಸ್‌ವರ್ಡ್ ಮರುಪಡೆಯುವಿಕೆ ಲಭ್ಯವಿಲ್ಲ.',
  'Set up your Farmova workspace.': 'ನಿಮ್ಮ ಫಾರ್ಮೋವಾ ಕಾರ್ಯಸ್ಥಳವನ್ನು ಸಿದ್ಧಪಡಿಸಿ.',
  'Back to home': 'ಮುಖಪುಟಕ್ಕೆ ಹಿಂತಿರುಗಿ',
  'Email address': 'ಇಮೇಲ್ ವಿಳಾಸ', 'Password': 'ಪಾಸ್‌ವರ್ಡ್', 'Confirm password': 'ಪಾಸ್‌ವರ್ಡ್ ದೃಢೀಕರಿಸಿ',
  'Use an…3917 tokens truncated… ಹೊಲ ತೆರೆಯಿರಿ',
  'Demo farm': 'ಮಾದರಿ ಹೊಲ', 'Your field': 'ನಿಮ್ಮ ಹೊಲ', 'Reset view': 'ನೋಟ ಮರುಹೊಂದಿಸಿ',
  'Demo data · Illustrative zones and layout.': 'ಮಾದರಿ ಮಾಹಿತಿ · ಉದಾಹರಣೆಯ ವಲಯಗಳು ಮತ್ತು ವಿನ್ಯಾಸ.',
  'Illustrative plant count': 'ಅಂದಾಜು ಸಸ್ಯಗಳ ಸಂಖ್ಯೆ', 'Approximate plot area': 'ಅಂದಾಜು ಜಾಗದ ವಿಸ್ತೀರ್ಣ',
  'trees': 'ಮರಗಳು', 'plants': 'ಸಸ್ಯಗಳು', 'seedlings': 'ಸಸಿಗಳು',
  'Sample planning figures only. Plant counts and plot area are illustrative, not measured farm data.': 'ಇವು ಮಾದರಿ ಯೋಜನಾ ಅಂಕಿಗಳು ಮಾತ್ರ. ಸಸ್ಯಗಳ ಸಂಖ್ಯೆ ಮತ್ತು ಜಾಗದ ವಿಸ್ತೀರ್ಣವು ಉದಾಹರಣೆಗೆ ಮಾತ್ರ; ಹೊಲದಲ್ಲಿ ಅಳೆಯಲಾದ ಮಾಹಿತಿಯಲ್ಲ.',
  'Illustrative layout · Zone names, areas and alerts come from your account.': 'ಉದಾಹರಣೆಯ ವಿನ್ಯಾಸ · ವಲಯಗಳ ಹೆಸರು, ವಿಸ್ತೀರ್ಣ ಮತ್ತು ಎಚ್ಚರಿಕೆಗಳು ನಿಮ್ಮ ಖಾತೆಯಿಂದ ಪಡೆಯಲಾಗಿದೆ.',
  'Select zone': 'ವಲಯ ಆಯ್ಕೆಮಾಡಿ', 'No zones to visualize': 'ತೋರಿಸಲು ವಲಯಗಳಿಲ್ಲ', 'Zone information': 'ವಲಯದ ಮಾಹಿತಿ',
  'Demo zone · No measured crop health.': 'ಮಾದರಿ ವಲಯ · ಬೆಳೆ ಆರೋಗ್ಯವನ್ನು ಅಳೆಯಲಾಗಿಲ್ಲ.',
  'Active field alerts recorded.': 'ಸಕ್ರಿಯ ಹೊಲದ ಎಚ್ಚರಿಕೆಗಳನ್ನು ದಾಖಲಿಸಲಾಗಿದೆ.', 'Checking field alerts…': 'ಹೊಲದ ಎಚ್ಚರಿಕೆಗಳನ್ನು ಪರಿಶೀಲಿಸಲಾಗುತ್ತಿದೆ…',
  'Field alerts unavailable.': 'ಹೊಲದ ಎಚ್ಚರಿಕೆಗಳು ಲಭ್ಯವಿಲ್ಲ.', 'No active field alerts recorded. Crop health is unassessed.': 'ಸಕ್ರಿಯ ಹೊಲದ ಎಚ್ಚರಿಕೆಗಳಿಲ್ಲ. ಬೆಳೆ ಆರೋಗ್ಯವನ್ನು ಮೌಲ್ಯಮಾಪನ ಮಾಡಿಲ್ಲ.',
  'Acknowledge alert': 'ಎಚ್ಚರಿಕೆಯನ್ನು ದೃಢೀಕರಿಸಿ', 'Select a zone': 'ವಲಯ ಆಯ್ಕೆಮಾಡಿ',
  'Photogrammetry preview of a village farm field': 'ಗ್ರಾಮದ ಹೊಲದ ಫೋಟೋಗ್ರಾಮೆಟ್ರಿ ಪೂರ್ವವೀಕ್ಷಣೆ',
  'Photogrammetry field reference': 'ಫೋಟೋಗ್ರಾಮೆಟ್ರಿ ಹೊಲದ ಮಾದರಿ', 'View model on CGTrader': 'CGTrader ನಲ್ಲಿ ಮಾದರಿ ನೋಡಿ',
  'Use my location': 'ನನ್ನ ಸ್ಥಳ ಬಳಸಿ', 'Finding your location…': 'ನಿಮ್ಮ ಸ್ಥಳ ಹುಡುಕಲಾಗುತ್ತಿದೆ…', 'City name': 'ನಗರದ ಹೆಸರು',
  'Search for a city': 'ನಗರ ಹುಡುಕಿ', 'Searching…': 'ಹುಡುಕಲಾಗುತ್ತಿದೆ…', 'Search': 'ಹುಡುಕಿ', 'City search results': 'ನಗರ ಹುಡುಕಾಟ ಫಲಿತಾಂಶಗಳು',
  'Saved farm': 'ಉಳಿಸಿದ ಹೊಲ', 'Select a farm': 'ಹೊಲ ಆಯ್ಕೆಮಾಡಿ', 'Choose a location': 'ಸ್ಥಳ ಆಯ್ಕೆಮಾಡಿ',
  'Use your device location or search for a city to see its weather.': 'ಹವಾಮಾನ ನೋಡಲು ಸಾಧನದ ಸ್ಥಳ ಬಳಸಿ ಅಥವಾ ನಗರವನ್ನು ಹುಡುಕಿ.',
  'Conditions at': 'ಹವಾಮಾನ ಸಮಯ', 'Waiting for the latest conditions': 'ಇತ್ತೀಚಿನ ಹವಾಮಾನಕ್ಕಾಗಿ ಕಾಯಲಾಗುತ್ತಿದೆ', 'Refresh': 'ಮತ್ತೆ ಲೋಡ್ ಮಾಡಿ',
  'Showing the last available forecast.': 'ಕೊನೆಯದಾಗಿ ಲಭ್ಯವಿದ್ದ ಮುನ್ಸೂಚನೆಯನ್ನು ತೋರಿಸಲಾಗುತ್ತಿದೆ.', 'Fetching weather…': 'ಹವಾಮಾನ ಪಡೆಯಲಾಗುತ್ತಿದೆ…',
  'Temperature': 'ತಾಪಮಾನ', 'Humidity': 'ಆರ್ದ್ರತೆ', 'Rainfall': 'ಮಳೆ ಪ್ರಮಾಣ', 'Wind speed': 'ಗಾಳಿಯ ವೇಗ',
  'Hourly temperature forecast': 'ಗಂಟೆಯ ತಾಪಮಾನ ಮುನ್ಸೂಚನೆ', 'Upcoming conditions': 'ಮುಂದಿನ ಹವಾಮಾನ ಸ್ಥಿತಿ',
  'Local time': 'ಸ್ಥಳೀಯ ಸಮಯ', 'Precipitation chance': 'ಮಳೆಯ ಸಾಧ್ಯತೆ', 'Wind': 'ಗಾಳಿ',
  'View recorded field alerts': 'ದಾಖಲಿಸಿದ ಹೊಲದ ಎಚ್ಚರಿಕೆಗಳನ್ನು ನೋಡಿ', 'Weather data by': 'ಹವಾಮಾನ ಮಾಹಿತಿ:',
  'Coordinates are sent to Open-Meteo to retrieve the forecast. Conditions refresh every 10 minutes while this page is open and visible.': 'ಮುನ್ಸೂಚನೆ ಪಡೆಯಲು ಸ್ಥಳ ನಿರ್ದೇಶಾಂಕಗಳನ್ನು Open-Meteo ಗೆ ಕಳುಹಿಸಲಾಗುತ್ತದೆ. ಈ ಪುಟ ತೆರೆದಿರುವಾಗ ಪ್ರತಿ 10 ನಿಮಿಷಕ್ಕೊಮ್ಮೆ ಹವಾಮಾನ ನವೀಕರಿಸಲಾಗುತ್ತದೆ.',
  'Location is unavailable in this browser. Search for a city instead.': 'ಈ ಬ್ರೌಸರ್‌ನಲ್ಲಿ ಸ್ಥಳ ಮಾಹಿತಿ ಲಭ್ಯವಿಲ್ಲ. ಬದಲಾಗಿ ನಗರವನ್ನು ಹುಡುಕಿ.',
  'Location permission was denied. Search for a city instead.': 'ಸ್ಥಳ ಅನುಮತಿಯನ್ನು ನಿರಾಕರಿಸಲಾಗಿದೆ. ಬದಲಾಗಿ ನಗರವನ್ನು ಹುಡುಕಿ.',
  'Your location could not be determined. Search for a city or try again.': 'ನಿಮ್ಮ ಸ್ಥಳವನ್ನು ಕಂಡುಹಿಡಿಯಲಾಗಲಿಲ್ಲ. ನಗರ ಹುಡುಕಿ ಅಥವಾ ಮತ್ತೆ ಪ್ರಯತ್ನಿಸಿ.',
  'No matching city found. Try a nearby city or a different spelling.': 'ಹೊಂದುವ ನಗರ ಸಿಗಲಿಲ್ಲ. ಹತ್ತಿರದ ನಗರ ಅಥವಾ ಬೇರೆ ಕಾಗುಣಿತ ಪ್ರಯತ್ನಿಸಿ.',
  'City search is temporarily unavailable. Try again or use your current location.': 'ನಗರ ಹುಡುಕಾಟ ತಾತ್ಕಾಲಿಕವಾಗಿ ಲಭ್ಯವಿಲ್ಲ. ಮತ್ತೆ ಪ್ರಯತ್ನಿಸಿ ಅಥವಾ ಪ್ರಸ್ತುತ ಸ್ಥಳ ಬಳಸಿ.',
  'Add a farm': 'ಹೊಲ ಸೇರಿಸಿ',
  'Farm name': 'ಹೊಲದ ಹೆಸರು', 'Saved farms': 'ಉಳಿಸಿದ ಹೊಲಗಳು', 'No farms saved on this device': 'ಈ ಸಾಧನದಲ್ಲಿ ಹೊಲಗಳನ್ನು ಉಳಿಸಿಲ್ಲ',
  'Farm records could not be saved on this device.': 'ಈ ಸಾಧನದಲ್ಲಿ ಹೊಲದ ದಾಖಲೆಗಳನ್ನು ಉಳಿಸಲಾಗಲಿಲ್ಲ.',
  'Get started with guided questions about scanning and field scouting.': 'ಸ್ಕ್ಯಾನಿಂಗ್ ಮತ್ತು ಹೊಲ ಪರಿಶೀಲನೆಗೆ ಮಾರ್ಗದರ್ಶಿತ ಪ್ರಶ್ನೆಗಳೊಂದಿಗೆ ಪ್ರಾರಂಭಿಸಿ.',
  'Choose a question': 'ಪ್ರಶ್ನೆಯನ್ನು ಆಯ್ಕೆಮಾಡಿ', 'How do I take a clear scan?': 'ಸ್ಪಷ್ಟ ಸ್ಕ್ಯಾನ್ ಚಿತ್ರವನ್ನು ಹೇಗೆ ತೆಗೆಯುವುದು?',
  'Photograph one leaf in even daylight. Fill the frame, focus on the affected area, and include the crop name.': 'ಸಮಪ್ರಮಾಣದ ಹಗಲು ಬೆಳಕಿನಲ್ಲಿ ಒಂದು ಎಲೆಯ ಚಿತ್ರ ತೆಗೆಯಿರಿ. ಚಿತ್ರದಲ್ಲಿ ಎಲೆ ತುಂಬುವಂತೆ ಮಾಡಿ, ಪೀಡಿತ ಭಾಗಕ್ಕೆ ಫೋಕಸ್ ಮಾಡಿ ಮತ್ತು ಬೆಳೆಯ ಹೆಸರನ್ನು ಸೇರಿಸಿ.',
  'What should I do after an uncertain result?': 'ಅನಿಶ್ಚಿತ ಫಲಿತಾಂಶ ಬಂದರೆ ಏನು ಮಾಡಬೇಕು?',
  'Retake the photo from a different angle. If symptoms are spreading, note when they began and ask a local agricultural extension service to identify the cause.': 'ಬೇರೆ ಕೋನದಿಂದ ಮತ್ತೆ ಚಿತ್ರ ತೆಗೆಯಿರಿ. ಲಕ್ಷಣಗಳು ಹರಡುತ್ತಿದ್ದರೆ ಅವು ಯಾವಾಗ ಆರಂಭವಾದವು ಎಂದು ದಾಖಲಿಸಿ ಮತ್ತು ಕಾರಣ ತಿಳಿಯಲು ಸ್ಥಳೀಯ ಕೃಷಿ ವಿಸ್ತರಣಾ ಸೇವೆಯನ್ನು ಸಂಪರ್ಕಿಸಿ.',
  'How do I scout after wet weather?': 'ಮಳೆಗಾಲದ ನಂತರ ಹೊಲವನ್ನು ಹೇಗೆ ಪರಿಶೀಲಿಸಬೇಕು?',
  'Check a few plants across the field and record where symptoms appear. Compare affected and unaffected plants and avoid handling wet foliage.': 'ಹೊಲದ ವಿವಿಧ ಭಾಗಗಳ ಕೆಲವು ಸಸ್ಯಗಳನ್ನು ಪರಿಶೀಲಿಸಿ ಮತ್ತು ಲಕ್ಷಣಗಳು ಕಂಡ ಸ್ಥಳವನ್ನು ದಾಖಲಿಸಿ. ಪೀಡಿತ ಮತ್ತು ಆರೋಗ್ಯಕರ ಸಸ್ಯಗಳನ್ನು ಹೋಲಿಸಿ; ಒದ್ದೆಯಾದ ಎಲೆಗಳನ್ನು ಮುಟ್ಟಬೇಡಿ.',
  'Pick a question to get guidance': 'ಮಾರ್ಗದರ್ಶನಕ್ಕಾಗಿ ಪ್ರಶ್ನೆಯನ್ನು ಆಯ್ಕೆಮಾಡಿ',
  'All scans': 'ಎಲ್ಲ ಸ್ಕ್ಯಾನ್‌ಗಳು',
  'Search by crop or result': 'ಬೆಳೆ ಅಥವಾ ಫಲಿತಾಂಶದ ಮೂಲಕ ಹುಡುಕಿ', 'Score unavailable': 'ಅಂಕ ಲಭ್ಯವಿಲ್ಲ', 'model score': 'ಮಾದರಿಯ ಅಂಕ',
  'Remove local scan': 'ಸ್ಥಳೀಯ ಸ್ಕ್ಯಾನ್ ತೆಗೆದುಹಾಕಿ', 'Could not remove this scan.': 'ಈ ಸ್ಕ್ಯಾನ್ ತೆಗೆದುಹಾಕಲಾಗಲಿಲ್ಲ.',
  'This scan is unavailable on this device': 'ಈ ಸಾಧನದಲ್ಲಿ ಈ ಸ್ಕ್ಯಾನ್ ಲಭ್ಯವಿಲ್ಲ', 'No scans match your search': 'ನಿಮ್ಮ ಹುಡುಕಾಟಕ್ಕೆ ಹೊಂದುವ ಸ್ಕ್ಯಾನ್‌ಗಳಿಲ್ಲ',
  'Use the screening result to prepare for a confirmed diagnosis.': 'ದೃಢೀಕೃತ ರೋಗನಿರ್ಣಯಕ್ಕೆ ಸಿದ್ಧರಾಗಲು ಪರೀಕ್ಷೆಯ ಫಲಿತಾಂಶ ಬಳಸಿ.',
  'Before treating a crop': 'ಬೆಳೆಗೆ ಚಿಕಿತ್ಸೆ ನೀಡುವ ಮೊದಲು',
  'Record the crop, affected area, and when symptoms first appeared.': 'ಬೆಳೆ, ಪೀಡಿತ ಭಾಗ ಮತ್ತು ಲಕ್ಷಣಗಳು ಮೊದಲು ಕಂಡ ಸಮಯವನ್ನು ದಾಖಲಿಸಿ.',
  'Photograph both sides of a leaf and compare symptoms across several plants.': 'ಎಲೆಯ ಎರಡೂ ಬದಿಗಳನ್ನು ಚಿತ್ರಿಸಿ ಮತ್ತು ಹಲವು ಸಸ್ಯಗಳ ಲಕ್ಷಣಗಳನ್ನು ಹೋಲಿಸಿ.',
  'Ask your local agricultural extension service to confirm the cause before choosing a treatment.': 'ಚಿಕಿತ್ಸೆ ಆಯ್ಕೆಮಾಡುವ ಮೊದಲು ಕಾರಣ ದೃಢಪಡಿಸಲು ಸ್ಥಳೀಯ ಕೃಷಿ ವಿಸ್ತರಣಾ ಸೇವೆಯನ್ನು ಸಂಪರ್ಕಿಸಿ.',
  'Screen a leaf': 'ಎಲೆಯನ್ನು ಪರೀಕ್ಷಿಸಿ',
}

const tamil: Record<string, string> = {
  'Overview': 'கண்ணோட்டம்', 'AI Plant Scanner': 'AI தாவர ஸ்கேனர்', 'My Farms': 'எனது பண்ணைகள்',
  '3D Field View': '3D வயல் காட்சி', 'Weather Intelligence': 'வானிலை தகவல்', 'Disease Treatment': 'நோய் சிகிச்சை',
  'Agriculture Resources': 'வேளாண் வளங்கள்', 'Market Intelligence': 'சந்தை தகவல்', 'Scan History': 'ஸ்கேன் வரலாறு',
  'Farmova workspace': 'Farmova பணியிடம்', 'Choose language': 'மொழியைத் தேர்ந்தெடுக்கவும்',
  'English': 'ஆங்கிலம்', 'Hindi': 'இந்தி', 'Kannada': 'கன்னடம்', 'Tamil': 'தமிழ்', 'Telugu': 'தெலுங்கு',
  'Use Kannada': 'கன்னடத்தைப் பயன்படுத்தவும்', 'Use Tamil': 'தமிழைப் பயன்படுத்தவும்', 'Use Telugu': 'தெலுங்கைப் பயன்படுத்தவும்',
  'FARM OVERVIEW': 'பண்ணை கண்ணோட்டம்', 'FARMING TOOLS': 'விவசாயக் கருவிகள்',
  'Your farm. Your intelligence.': 'உங்கள் பண்ணை. உங்கள் அறிவு.', 'Your future.': 'உங்கள் எதிர்காலம்.',
  'Explore Farmova’s free farming tools. Your farm notes and scan history are saved only in this browser.': 'Farmova-வின் இலவச விவசாயக் கருவிகளைப் பயன்படுத்துங்கள். உங்கள் பண்ணைக் குறிப்புகளும் ஸ்கேன் வரலாறும் இந்த உலாவியில் மட்டுமே சேமிக்கப்படும்.',
  'Scan a leaf': 'இலையை ஸ்கேன் செய்யவும்', 'Start with what your field needs.': 'உங்கள் வயலுக்குத் தேவையானதுடன் தொடங்குங்கள்.',
  'Screen a leaf photo with the configured disease model.': 'அமைக்கப்பட்ட நோய் மாதிரியைப் பயன்படுத்தி இலையின் படத்தைப் பரிசோதிக்கவும்.',
  'Keep farm notes on this device.': 'இந்தச் சாதனத்தில் பண்ணைக் குறிப்புகளை வைத்திருங்கள்.',
  'Check the forecast for any city or your location.': 'எந்த நகரத்திற்கும் உங்கள் இருப்பிடத்திற்கும் வானிலை முன்னறிவிப்பைப் பார்க்கவும்.',
  'Browse reviewed disease guidance and safety notes.': 'மதிப்பாய்வு செய்யப்பட்ட நோய் வழிகாட்டுதல்களையும் பாதுகாப்புக் குறிப்புகளையும் பார்க்கவும்.',
  'Visit official agriculture information sources.': 'அதிகாரப்பூர்வ வேளாண் தகவல் மூலங்களைப் பார்வையிடவும்.',
  'Explore historical MSP and available mandi prices.': 'வரலாற்று MSP மற்றும் கிடைக்கும் மண்டி விலைகளைப் பார்க்கவும்.',
  'Open tool': 'கருவியைத் திறக்கவும்',
}

const telugu: Record<string, string> = {
  'Overview': 'అవలోకనం', 'AI Plant Scanner': 'AI మొక్కల స్కానర్', 'My Farms': 'నా పొలాలు',
  '3D Field View': '3D పొలం వీక్షణ', 'Weather Intelligence': 'వాతావరణ సమాచారం', 'Disease Treatment': 'వ్యాధి చికిత్స',
  'Agriculture Resources': 'వ్యవసాయ వనరులు', 'Market Intelligence': 'మార్కెట్ సమాచారం', 'Scan History': 'స్కాన్ చరిత్ర',
  'Farmova workspace': 'Farmova కార్యస్థలం', 'Choose language': 'భాషను ఎంచుకోండి',
  'English': 'ఆంగ్లం', 'Hindi': 'హిందీ', 'Kannada': 'కన్నడ', 'Tamil': 'తమిళం', 'Telugu': 'తెలుగు',
  'Use Kannada': 'కన్నడను ఉపయోగించండి', 'Use Tamil': 'తమిళాన్ని ఉపయోగించండి', 'Use Telugu': 'తెలుగును ఉపయోగించండి',
  'FARM OVERVIEW': 'పొలం అవలోకనం', 'FARMING TOOLS': 'వ్యవసాయ సాధనాలు',
  'Your farm. Your intelligence.': 'మీ పొలం. మీ విజ్ఞానం.', 'Your future.': 'మీ భవిష్యత్తు.',
  'Explore Farmova’s free farming tools. Your farm notes and scan history are saved only in this browser.': 'Farmova ఉచిత వ్యవసాయ సాధనాలను ఉపయోగించండి. మీ పొలం గమనికలు, స్కాన్ చరిత్ర ఈ బ్రౌజర్‌లో మాత్రమే భద్రపరచబడతాయి.',
  'Scan a leaf': 'ఆకును స్కాన్ చేయండి', 'Start with what your field needs.': 'మీ పొలానికి అవసరమైన దానితో ప్రారంభించండి.',
  'Screen a leaf photo with the configured disease model.': 'కాన్ఫిగర్ చేసిన వ్యాధి నమూనాతో ఆకు ఫోటోను పరిశీలించండి.',
  'Keep farm notes on this device.': 'ఈ పరికరంలో పొలం గమనికలను ఉంచండి.',
  'Check the forecast for any city or your location.': 'ఏ నగరం లేదా మీ ప్రదేశానికి అయినా వాతావరణ సూచన చూడండి.',
  'Browse reviewed disease guidance and safety notes.': 'సమీక్షించిన వ్యాధి మార్గదర్శకాలు, భద్రతా సూచనలు చూడండి.',
  'Visit official agriculture information sources.': 'అధికారిక వ్యవసాయ సమాచార వనరులను సందర్శించండి.',
  'Explore historical MSP and available mandi prices.': 'చారిత్రక MSP, అందుబాటులో ఉన్న మండీ ధరలను చూడండి.',
  'Open tool': 'సాధనాన్ని తెరవండి',
}

type LanguageContextValue = { language: Language; setLanguage: (language: Language) => void; t: (text: string) => string }
const LanguageContext = createContext<LanguageContextValue | null>(null)

function savedLanguage(): Language {
  const value = localStorage.getItem(storageKey)
  return value === 'kn' || value === 'hi' || value === 'ta' || value === 'te' ? value : 'en'
}

export function LanguageProvider({ children }: { children: ReactNode }) {
  const [language, setLanguageState] = useState<Language>(savedLanguage)
  function setLanguage(value: Language) {
    setLanguageState(value)
    localStorage.setItem(storageKey, value)
  }
  useEffect(() => {
    document.documentElement.lang = language
  }, [language])
  const t = (text: string) => language === 'kn' ? kannada[text] ?? text : language === 'ta' ? tamil[text] ?? text : language === 'te' ? telugu[text] ?? text : text
  return <LanguageContext.Provider value={{ language, setLanguage, t }}>{children}</LanguageContext.Provider>
}

export function useLanguage() {
  const value = useContext(LanguageContext)
  if (!value) throw new Error('Language provider is missing')
  return value
}

