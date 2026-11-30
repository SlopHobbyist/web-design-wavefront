/* The set-up MUI's documentation gives: React, the Roboto weights it asks
   for, CssBaseline, path imports for components and icons. Rendered on the
   client, which is how a Vite + React project starts out. */
import * as React from 'react';
import { createRoot } from 'react-dom/client';
import '@fontsource/roboto/300.css';
import '@fontsource/roboto/400.css';
import '@fontsource/roboto/500.css';
import '@fontsource/roboto/700.css';
import { ThemeProvider, createTheme } from '@mui/material/styles';
import CssBaseline from '@mui/material/CssBaseline';
import AppBar from '@mui/material/AppBar';
import Toolbar from '@mui/material/Toolbar';
import IconButton from '@mui/material/IconButton';
import Typography from '@mui/material/Typography';
import Drawer from '@mui/material/Drawer';
import List from '@mui/material/List';
import ListItemButton from '@mui/material/ListItemButton';
import ListItemIcon from '@mui/material/ListItemIcon';
import ListItemText from '@mui/material/ListItemText';
import Container from '@mui/material/Container';
import Stack from '@mui/material/Stack';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Card from '@mui/material/Card';
import CardHeader from '@mui/material/CardHeader';
import CardContent from '@mui/material/CardContent';
import CardActions from '@mui/material/CardActions';
import Avatar from '@mui/material/Avatar';
import TextField from '@mui/material/TextField';
import MenuItem from '@mui/material/MenuItem';
import FormControlLabel from '@mui/material/FormControlLabel';
import Checkbox from '@mui/material/Checkbox';
import Switch from '@mui/material/Switch';
import Tabs from '@mui/material/Tabs';
import Tab from '@mui/material/Tab';
import Table from '@mui/material/Table';
import TableBody from '@mui/material/TableBody';
import TableCell from '@mui/material/TableCell';
import TableContainer from '@mui/material/TableContainer';
import TableHead from '@mui/material/TableHead';
import TableRow from '@mui/material/TableRow';
import Dialog from '@mui/material/Dialog';
import DialogTitle from '@mui/material/DialogTitle';
import DialogContent from '@mui/material/DialogContent';
import DialogContentText from '@mui/material/DialogContentText';
import DialogActions from '@mui/material/DialogActions';
import Snackbar from '@mui/material/Snackbar';
import MenuIcon from '@mui/icons-material/Menu';
import SettingsIcon from '@mui/icons-material/Settings';
import HomeIcon from '@mui/icons-material/Home';
import FolderIcon from '@mui/icons-material/Folder';
import GroupIcon from '@mui/icons-material/Group';
import BarChartIcon from '@mui/icons-material/BarChart';
import CreditCardIcon from '@mui/icons-material/CreditCard';
import AddIcon from '@mui/icons-material/Add';
import RocketLaunchIcon from '@mui/icons-material/RocketLaunch';
import InsightsIcon from '@mui/icons-material/Insights';
import SupportAgentIcon from '@mui/icons-material/SupportAgent';

const theme = createTheme({ palette: { mode: 'dark' } });

const NAV = [
  ['Overview', HomeIcon], ['Projects', FolderIcon], ['Team', GroupIcon],
  ['Reports', BarChartIcon], ['Billing', CreditCardIcon], ['Settings', SettingsIcon]
];

const CARDS = [
  ['Launch plan', 'Due 14 March', RocketLaunchIcon, 'Checklist, owners and dates for the spring release, from the final design review through to the announcement.'],
  ['Quarterly review', 'Due 28 March', InsightsIcon, 'Revenue, retention and support numbers for the quarter, with the commentary each team lead has added so far.'],
  ['Support rota', 'Updated yesterday', SupportAgentIcon, 'Who is on call this month, the handover notes from last week, and the open escalations that still need an owner.']
];

const ROWS = [
  ['Launch plan', 'Ada Lovelace', 'On track', '$48,000'],
  ['Quarterly review', 'Grace Hopper', 'On track', '$12,500'],
  ['Support rota', 'Alan Turing', 'At risk', '$7,200'],
  ['Website refresh', 'Katherine Johnson', 'Paused', '$31,000'],
  ['Data migration', 'Edsger Dijkstra', 'Ahead', '$19,750']
];

const PANELS = [
  'Five projects are active this quarter. Two are ahead of schedule and one is waiting on a budget decision.',
  'Twelve updates were posted in the last seven days, most of them on the launch plan.',
  'Project defaults, notification rules and who is allowed to archive are managed here.'
];

const threeUp = { display: 'grid', gap: 2, gridTemplateColumns: { xs: '1fr', md: 'repeat(3, 1fr)' } };

function App() {
  const [drawer, setDrawer] = React.useState(false);
  const [tab, setTab] = React.useState(0);
  const [dialog, setDialog] = React.useState(false);
  const [toast, setToast] = React.useState(false);
  const [role, setRole] = React.useState('Viewer');

  return (
    <ThemeProvider theme={theme}>
      <CssBaseline />
      <AppBar position="sticky">
        <Toolbar>
          <IconButton edge="start" color="inherit" aria-label="Open navigation" onClick={() => setDrawer(true)} sx={{ mr: 2 }}>
            <MenuIcon />
          </IconButton>
          <Typography variant="h6" component="div" sx={{ flexGrow: 1 }}>Acme Console</Typography>
          <IconButton color="inherit" aria-label="Settings"><SettingsIcon /></IconButton>
        </Toolbar>
      </AppBar>

      <Drawer open={drawer} onClose={() => setDrawer(false)}>
        <Box sx={{ width: 280 }} role="presentation">
          <Typography variant="h6" sx={{ p: 2 }}>Acme Console</Typography>
          <List>
            {NAV.map(([label, Icon], index) => (
              <ListItemButton key={label} selected={index === 0}>
                <ListItemIcon><Icon /></ListItemIcon>
                <ListItemText primary={label} />
              </ListItemButton>
            ))}
          </List>
        </Box>
      </Drawer>

      <Container component="main" id="main" sx={{ py: 6 }}>
        <Stack spacing={4}>
          <Box>
            <Typography variant="h4" component="h1">Projects</Typography>
            <Typography color="text.secondary" sx={{ mt: 1 }}>
              Everything your team is working on this quarter, with owners, status and budget in one place.
            </Typography>
            <Stack direction="row" spacing={1.5} sx={{ mt: 2, flexWrap: 'wrap' }}>
              <Button variant="contained" startIcon={<AddIcon />}>New project</Button>
              <Button variant="outlined">Import</Button>
              <Button variant="text">Learn more</Button>
            </Stack>
          </Box>

          <Box sx={threeUp}>
            {CARDS.map(([title, subtitle, Icon, body]) => (
              <Card key={title}>
                <CardHeader avatar={<Avatar><Icon /></Avatar>} title={title} subheader={subtitle} />
                <CardContent><Typography variant="body2">{body}</Typography></CardContent>
                <CardActions><Button size="small">Open</Button></CardActions>
              </Card>
            ))}
          </Box>

          <Card>
            <CardContent>
              <Stack spacing={2}>
                <Typography variant="h6" component="h2">Invite a teammate</Typography>
                <Box sx={threeUp}>
                  <TextField id="invite-name" label="Full name" placeholder="Ada Lovelace" />
                  <TextField id="invite-email" label="Email" type="email" placeholder="ada@example.com" />
                  <TextField id="invite-role" select label="Role" value={role} onChange={(event) => setRole(event.target.value)}>
                    <MenuItem value="Viewer">Viewer</MenuItem>
                    <MenuItem value="Editor">Editor</MenuItem>
                    <MenuItem value="Admin">Admin</MenuItem>
                  </TextField>
                </Box>
                <Stack direction="row" spacing={3} sx={{ flexWrap: 'wrap' }}>
                  <FormControlLabel control={<Checkbox defaultChecked />} label="Send a welcome email" />
                  <FormControlLabel control={<Switch />} label="Allow billing access" />
                </Stack>
                <Box><Button id="send-invite" variant="contained" onClick={() => setToast(true)}>Send invite</Button></Box>
              </Stack>
            </CardContent>
          </Card>

          <Box>
            <Tabs value={tab} onChange={(event, value) => setTab(value)} aria-label="Project sections">
              <Tab label="Overview" id="tab-1" aria-controls="panel-1" />
              <Tab label="Activity" id="tab-2" aria-controls="panel-2" />
              <Tab label="Settings" id="tab-3" aria-controls="panel-3" />
            </Tabs>
            {PANELS.map((text, index) => (
              <Box key={index} role="tabpanel" id={'panel-' + (index + 1)} aria-labelledby={'tab-' + (index + 1)} hidden={tab !== index} sx={{ pt: 2 }}>
                <Typography variant="body2">{text}</Typography>
              </Box>
            ))}
          </Box>

          <TableContainer>
            <Table>
              <TableHead>
                <TableRow>
                  <TableCell>Project</TableCell><TableCell>Owner</TableCell><TableCell>Status</TableCell><TableCell align="right">Budget</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {ROWS.map((row) => (
                  <TableRow key={row[0]} hover>
                    <TableCell>{row[0]}</TableCell><TableCell>{row[1]}</TableCell><TableCell>{row[2]}</TableCell><TableCell align="right">{row[3]}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </TableContainer>

          <Box><Button id="open-dialog" variant="outlined" onClick={() => setDialog(true)}>Archive project</Button></Box>
        </Stack>
      </Container>

      <Dialog open={dialog} onClose={() => setDialog(false)} aria-labelledby="archive-title">
        <DialogTitle id="archive-title">Archive this project?</DialogTitle>
        <DialogContent>
          <DialogContentText>Archived projects are hidden from the team and can be restored at any time from settings.</DialogContentText>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setDialog(false)}>Cancel</Button>
          <Button onClick={() => setDialog(false)}>Archive</Button>
        </DialogActions>
      </Dialog>

      <Snackbar open={toast} autoHideDuration={4000} onClose={() => setToast(false)} message="Invitation sent" />
    </ThemeProvider>
  );
}

createRoot(document.getElementById('root')).render(<App />);
